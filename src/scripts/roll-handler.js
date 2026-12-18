import { Utils } from './utils.js'

// Core Module Imports
import { MODULE, ROLL_TYPE } from './constants.js';
import { RollHandlerActorData } from './models/actor-data.js';
import { Settings } from './settings.js';

export let RollHandler = null

Hooks.once('tokenActionHudCoreApiReady', async (coreModule) => {
    RollHandler = class RollHandler extends coreModule.api.RollHandler {

        actorData = new RollHandlerActorData();

        get skipActionDialog() {
            const skip = Settings.pf1SkipActionDialogs;
            return skip !== this.isShift;
        }

        #logInvalidMulti = (action) => {
            console.error(`TAH - this shouldn't happen`, action);
            ui.notifications.warn(`TAH tried to perform an action that wasn't intended for multiple tokens`);
        };

        #logInvalidAction = (action) => {
            console.error(`TAH - this shouldn't happen`, action);
            ui.notifications.warn(`TAH tried to perform an action that doesn't exist`);
        }

        /**
         * Handle Action Event
         * @override
         * @param {object} event
         * @param {string} encodedValue
         */
        async handleActionClick(event, encodedValue) {
            const action = JSON.parse(encodedValue);
            this.actorData = new RollHandlerActorData(action);

            const { actionId, actor, actors, book, enable, item, rollType, subAction, tokens } = this.actorData;

            switch (rollType) {
                case ROLL_TYPE.abilityCheck: await Promise.all(actors.map((actor) => actor.rollAbilityTest(actionId, { skipDialog: this.skipActionDialog }))); break;
                case ROLL_TYPE.addToCombat: await this.#_addToCombat(); break;
                case ROLL_TYPE.bab: await Promise.all(actors.map((actor) => actor.rollBAB({ skipDialog: this.skipActionDialog }))); break;
                case ROLL_TYPE.buff:
                    if (this.actorData.isMulti) this.#logInvalidMulti(action);
                    else if (!item) this.#logInvalidAction(action);
                    else await this.#_rollBuff();
                    break;
                case ROLL_TYPE.casterLevel: this.actorData.isMulti ? this.#logInvalidMulti(action) : await actor.system?.spells?.[book]?.rollCasterLevel({ skipDialog: this.skipActionDialog }); break;
                case ROLL_TYPE.cmb: await this.#_rollCombatManeuver(actionId); break;
                case ROLL_TYPE.concentration: this.actorData.isMulti ? this.#logInvalidMulti(action) : await actor.system?.spells?.[book]?.rollConcentration({ skipDialog: this.skipActionDialog }); break;
                case ROLL_TYPE.condition: await Promise.all(actors.map((actor) => actor.setCondition(actionId, enable))); break;
                case ROLL_TYPE.defenses: await this.#_displayDefenses(); break;
                case ROLL_TYPE.endTurn: this.actorData.isMulti ? this.#logInvalidMulti(action) : await this.#_endTurn(); break;
                case ROLL_TYPE.initiative: await this.#_rollInitiative(); break;
                case ROLL_TYPE.item:
                    if (this.actorData.isMulti) this.#logInvalidMulti(action);
                    else if (!item || (action.subActionId && !subAction)) this.#logInvalidAction(action);
                    else await this.#_rollItem();
                    break;
                case ROLL_TYPE.makeInvisible: await this.#_makeInvisible(); break;
                case ROLL_TYPE.makeVisible: await this.#_makeVisible(); break;
                case ROLL_TYPE.melee: await Promise.all(actors.map((actor) => actor.rollAttack({ skipDialog: this.skipActionDialog, ranged: false }))); break;
                case ROLL_TYPE.openSettings: await this.#_openSettings(MODULE.ID); break;
                case ROLL_TYPE.openPf1Settings: await this.#_openSettings('system'); break;
                case ROLL_TYPE.openTokenConfig: await Promise.all(tokens.map((token) => token.document.sheet.render({ force: true }))); break;
                case ROLL_TYPE.ranged: await Promise.all(actors.map((actor) => actor.rollAttack({ skipDialog: this.skipActionDialog, ranged: true }))); break;
                case ROLL_TYPE.removeFromCombat: await this.#_removeFromCombat(); break;
                case ROLL_TYPE.rest: await this.#_rest(); break;
                case ROLL_TYPE.save: await Promise.all(actors.map((actor) => actor.rollSavingThrow(actionId, { skipDialog: this.skipActionDialog }))); break;
                case ROLL_TYPE.skill: await Promise.all(actors.filter((actor) => actor.skills.has(actionId)).map((actor) => actor.rollSkill(actionId, { skipDialog: this.skipActionDialog }))); break;
                case ROLL_TYPE.toggleSkip: await this.#_toggleSkipDialog(); break;
                case ROLL_TYPE.toggleTahGrid: await this.#_toggleTahGrid(); break;
                case ROLL_TYPE.toggleCategorizeSkills: await this.#_toggleCategorizeSkills(); break;
                case ROLL_TYPE.toggleFullSubskillNames: await this.#_toggleFullSubskillNames(); break;
                case ROLL_TYPE.toggleUntrainedSkills: await this.#_toggleUntrainedSkills(); break;
                default: this.#logInvalidAction(action); break;
            }
        }

        async #_addToCombat() {
            const { actor, tokens } = this.actorData;
            await this.#_ensureCombatants(actor, tokens);
            Hooks.callAll('forceUpdateTokenActionHud');
        }

        async #_rollCombatManeuver(actionId) {
            // PF1 uses an unregistered maneuver ID for a single, untyped CMB roll.
            const maneuver = actionId ?? 'string forces "melee cmb"';
            // const maneuver = actionId ?? null;
            const skipDialog = this.skipActionDialog;
            await Promise.all(this.actorData.actors
                .filter((actor) => !actor.system.config?.noManeuvers)
                .map((actor) => actor.rollAttack({ maneuver, skipDialog })));
        }

        async #_rollInitiative() {
            const { actor, tokens } = this.actorData;
            const selectedTokens = [...tokens];
            const skipDialog = this.skipActionDialog;
            const combat = await this.#_ensureCombatants(actor, selectedTokens);
            if (!combat) return;

            const ids = Utils.getCombatants(combat, selectedTokens, actor)
                .filter((combatant) => combatant.isOwner && (game.user.isGM || combatant.initiative === null))
                .map((combatant) => combatant.id);
            if (ids.length) await combat.rollInitiative(selectedTokens.length ? ids : ids.slice(0, 1), { skipDialog });

            Hooks.callAll('forceUpdateTokenActionHud');
        }

        async #_ensureCombatants(actor, tokens) {
            if (!actor?.id) return null;

            let combat = game.combat;
            if (!combat && !game.user.isGM) {
                ui.notifications.warn('COMBAT.NoneActive', { localize: true });
                return null;
            }

            if (tokens.length) {
                const missingTokens = tokens.filter((token) => token.actor && !token.document.inCombat).map((token) => token.document);
                if (!missingTokens.length) return combat;

                const created = await CONFIG.Token.documentClass.createCombatants(missingTokens, { combat });
                return combat ?? created[0]?.combat ?? game.combat;
            }

            if (Utils.getCombatants(combat, tokens, actor).length) return combat;

            // The always-visible actor HUD can target an actor without a scene token.
            combat ??= await CONFIG.Combat.documentClass.create({ scene: canvas.scene?.id, active: true }, { render: false });
            await combat?.createEmbeddedDocuments('Combatant', [{ actorId: actor.id }]);
            return combat;
        }

        async #_endTurn() {
            const combat = game.combat;
            if (combat && this.actorData.isCurrentCombatant) {
                await combat.nextTurn();
            }
        }

        async #_displayDefenses() {
            const { actor, tokens } = this.actorData;
            if (tokens.length) {
                await Promise.all(tokens.filter((token) => token.actor)
                    .map((token) => token.actor.displayDefenseCard({ token: token.document })));
            }
            else {
                await actor.displayDefenseCard?.();
            }
        }

        async #_makeVisible() {
            const updates = this.actorData.tokens
                .filter((token) => token.document.hidden)
                .map(t => ({ _id: t.id, hidden: false }));
            await canvas.scene.updateEmbeddedDocuments("Token", updates);
        }

        async #_makeInvisible() {
            const updates = this.actorData.tokens
                .filter((token) => !token.document.hidden)
                .map(t => ({ _id: t.id, hidden: true }));
            await canvas.scene.updateEmbeddedDocuments("Token", updates);
        }

        async #_openSettings(category) {
            const settingsWindow = game.settings.sheet;
            await settingsWindow.render({ force: true });
            settingsWindow.changeTab(category, 'categories');
        }

        async #_removeFromCombat() {
            const combat = game.combat;
            const { actor, tokens } = this.actorData;
            const combatants = Utils.getCombatants(combat, tokens, actor);
            const targets = tokens.length ? combatants : combatants.filter((combatant) => !combatant.tokenId).slice(0, 1);
            const ids = targets.map((combatant) => combatant.id);
            if (!ids.length) return;

            await combat.deleteEmbeddedDocuments('Combatant', ids);
            Hooks.callAll('forceUpdateTokenActionHud');
        }

        async #_rest() {
            await pf1.utils.party.rest({ actors: this.actorData.actors });
        }

        async #_rollBuff() {
            const { enable, item: buff } = this.actorData;

            if (this.isRightClick) {
                buff.sheet.render(true, { focus: true });
                return;
            }

            await buff.setActive(enable);
        }

        async #_rollItem() {
            const { item, subAction } = this.actorData;

            if (this.isRightClick) {
                await (subAction ?? item).sheet.render({ force: true, focus: true });
            }
            else if (subAction || item.hasAction) {
                await item.use({ actionId: subAction?.id, skipDialog: this.skipActionDialog });
            }
            else {
                await item.displayCard();
            }
        }

        async #_toggleSkipDialog() {
            await Settings.toggleSkipDialog();
            Hooks.callAll('forceUpdateTokenActionHud');
        }

        async #_toggleTahGrid() {
            await Settings.toggleTahGrid();
            Hooks.callAll('forceUpdateTokenActionHud');
        }

        async #_toggleCategorizeSkills() {
            await Settings.toggleCategorizeSkills();
            Hooks.callAll('forceUpdateTokenActionHud');
        }

        async #_toggleFullSubskillNames() {
            await Settings.toggleFullSubskillNames();
            Hooks.callAll('forceUpdateTokenActionHud');
        }

        async #_toggleUntrainedSkills() {
            await Settings.toggleUntrainedSkills();
            Hooks.callAll('forceUpdateTokenActionHud');
        }
    }
});
