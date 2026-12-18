import { ActionBuilderActorData } from './models/actor-data.js';
import { GROUP_MAP } from './groups.js';
import { ROLL_TYPE } from './constants.js';
import { Settings } from './settings.js';
import { Utils } from "./utils.js";

export let HudBuilder = null

Hooks.once('tokenActionHudCoreApiReady', async (coreModule) => {
    HudBuilder = class HudBuilder extends coreModule.api.ActionHandler {
        actorData = new ActionBuilderActorData();

        /**
         * Build System Actions
         * @override
         * @param {array} groupIds
         */
        async buildSystemActions(_groupIds) {
            const { actor, token } = this;
            this.actorData = new ActionBuilderActorData({ actor, token });

            if (!this.actorData.isValid) {
                return;
            }

            await Promise.all([
                this.#_buildSkills(),
                this.#_buildSaves(),
                this.#_buildChecks(),
                this.#_buildConditions(),

                this.#_buildCombat(),
                this.#_buildBuffs(),
                this.#_buildInventory(),
                this.#_buildSpells(),
                this.#_buildFeatures(),
                this.#_buildOtherItems(),
                this.#_buildUtils(),
            ]);
        }

        async #_buildChecks() {
            const saves = Object.keys(pf1.config.abilities);

            const actions = saves.map((key) => ({
                id: `ability-${key}`,
                info1: this.#modToInfo(this.actorData.actor.system.abilities[key].mod),
                encodedValue: this.#_encodeData(ROLL_TYPE.abilityCheck, key),
                name: pf1.config.abilities[key],
            }));
            this.addActions(actions, GROUP_MAP.checks.groups.checks);
        }

        async #_buildSaves() {
            const saves = Object.keys(pf1.config.savingThrows);

            const actions = saves.map((key) => ({
                id: `save-${key}`,
                encodedValue: this.#_encodeData(ROLL_TYPE.save, key),
                info1: this.#modToInfo(this.actorData.actor.system.attributes.savingThrows[key].total),
                name: pf1.config.savingThrows[key].label,
            }));
            this.addActions(actions, GROUP_MAP.saves.groups.saves);
        }

        async #_buildUtils() {
            const { groups } = GROUP_MAP.utility;

            const rest = {
                id: 'util-rest',
                name: Utils.localize('PF1.Rest.Verb'),
                tooltip: { content: Utils.localize('tooltips.rest') },
                encodedValue: this.#_encodeData(ROLL_TYPE.rest),
            }
            this.addActions([rest], groups.rest);

            const tokenActions = [];
            if (game.user.isGM) {
                const isHidden = this.actorData.tokens
                    .every((token) => token.document.hidden);
                tokenActions.push(isHidden ? {
                    id: 'util-makeVisible',
                    name: Utils.localize('actions.makeVisible'),
                    tooltip: { content: Utils.localize('tooltips.makeVisible') },
                    encodedValue: this.#_encodeData(ROLL_TYPE.makeVisible),
                } : {
                    id: 'util-makeInvisible',
                    name: Utils.localize('actions.makeInvisible'),
                    tooltip: { content: Utils.localize('tooltips.makeInvisible') },
                    encodedValue: this.#_encodeData(ROLL_TYPE.makeInvisible),
                });
            }

            if (game.user.can('TOKEN_CONFIGURE')
                && this.actorData.tokens.every((token) => token.isOwner)
            ) {
                tokenActions.push({
                    id: 'util-openTokenConfig',
                    name: Utils.localize('actions.openTokenConfig'),
                    tooltip: { content: Utils.localize('tooltips.openTokenConfig') },
                    encodedValue: this.#_encodeData(ROLL_TYPE.openTokenConfig),
                });
            };
            this.addActions(tokenActions, groups.token);

            const skipDialogs = Settings.pf1SkipActionDialogs;
            this.addActions([{
                id: 'util-toggleSkip',
                name: Utils.localize(skipDialogs ? 'actions.toggleSkipEnabled' : 'actions.toggleSkipDisabled'),
                tooltip: { content: Utils.localize('tooltips.toggleSkip') },
                encodedValue: this.#_encodeData(ROLL_TYPE.toggleSkip),
                cssClass: skipDialogs ? ' active' : '',
            }, {
                id: 'util-openPf1Settings',
                name: Utils.localize('actions.openSettings'),
                tooltip: { content: Utils.localize('tooltips.openPf1Settings') },
                encodedValue: this.#_encodeData(ROLL_TYPE.openPf1Settings),
            }], groups.pf1Settings);

            const tahActions = [{
                id: 'util-toggleTahGrid',
                name: Utils.localize('actions.toggleTahGrid'),
                tooltip: { content: Utils.localize('tooltips.toggleTahGrid') },
                encodedValue: this.#_encodeData(ROLL_TYPE.toggleTahGrid),
                cssClass: Settings.tahGrid ? ' active' : '',
            }, {
                id: 'util-openSettings',
                name: Utils.localize('actions.openSettings'),
                tooltip: { content: Utils.localize('tooltips.openSettings') },
                encodedValue: this.#_encodeData(ROLL_TYPE.openSettings),
            }];
            this.addActions(tahActions, groups.tahSettings);
        }

        async #_buildCombat() {
            const { groups } = GROUP_MAP.combat;
            const { actor, tokens, isMulti, combatants } = this.actorData;
            const [combatant] = combatants;

            let meleeMod, rangedMod;

            if (!isMulti && Settings.showModifiers) {
                meleeMod = this.#_getAttackModifier(actor, false);
                rangedMod = this.#_getAttackModifier(actor, true);
            }

            const basicActions = [{
                id: 'combat-showDefenses',
                name: Utils.localize('actions.displayDefenses'),
                encodedValue: this.#_encodeData(ROLL_TYPE.defenses),
            }, {
                id: 'combat-bab',
                encodedValue: this.#_encodeData(ROLL_TYPE.bab),
                info1: this.#modToInfo(actor.system.attributes.bab.total),
                name: Utils.localize('PF1.BAB.Abbr'),
            }, {
                id: 'combat-melee',
                encodedValue: this.#_encodeData(ROLL_TYPE.melee),
                info1: this.#modToInfo(meleeMod),
                name: Utils.localize('PF1.Melee'),
            }, {
                id: 'combat-ranged',
                encodedValue: this.#_encodeData(ROLL_TYPE.ranged),
                info1: this.#modToInfo(rangedMod),
                name: Utils.localize('PF1.Ranged'),
            }, {
                id: 'combat-initiative',
                name: Utils.localize('PF1.Initiative.Label'),
                encodedValue: this.#_encodeData(ROLL_TYPE.initiative),
                cssClass: combatant ? 'active' : '',
                info1: [null, undefined].includes(combatant?.initiative)
                    ? this.#modToInfo(actor.system.attributes.init.total)
                    : { text: combatant.initiative },
            }];

            if (game.user.isGM) {
                if (!combatant || tokens.some((token) => token.actor && !token.document.inCombat)) {
                    basicActions.push({
                        id: 'combat-addToCombat',
                        name: Utils.localize('COMBATANT.ACTIONS.Create'),
                        encodedValue: this.#_encodeData(ROLL_TYPE.addToCombat),
                    });
                }
                if (combatant) {
                    basicActions.push({
                        id: 'combat-removeFromCombat',
                        name: Utils.localize('COMBATANT.ACTIONS.Remove'),
                        encodedValue: this.#_encodeData(ROLL_TYPE.removeFromCombat),
                    });
                }
            }

            if (this.actorData.isCurrentCombatant) {
                basicActions.push({
                    id: 'combat-endTurn',
                    name: Utils.localize('COMBAT.TurnEnd'),
                    encodedValue: this.#_encodeData(ROLL_TYPE.endTurn),
                });
            }

            this.addActions(basicActions, groups.base);
            this.#_buildCombatManeuvers(groups.base);

            if (isMulti) {
                return;
            }

            var builds = Object.entries(groups)
                .filter(([key, _]) => key !== 'base')
                .map(([_, g]) => g)
                .map((group) => this.#_buildFilteredItemActions(group, Settings.showPassiveInventory));
            await Promise.all(builds);
        }

        #_getAttackModifier(actor, ranged) {
            const { meleeAbility, rangedAbility } = actor.system.attributes.attack;
            const action = new pf1.models.components.Action({
                name: Utils.localize(ranged ? 'PF1.Ranged' : 'PF1.Melee'),
                actionType: ranged ? 'rwak' : 'mwak',
                ability: { attack: ranged ? rangedAbility : meleeAbility },
                activation: { type: 'attack', unchained: { type: 'attack' } },
            });
            const item = new Item.implementation({
                name: Utils.localize('TYPES.Item.weapon'),
                type: 'attack',
                system: { actions: [action.toObject()] },
            }, { parent: actor });

            // Use the character sheet preview so building the HUD does not execute the attack.
            const [attack] = item.defaultAction.getAttacks({
                full: false,
                resolve: true,
                conditionals: true,
                bonuses: true,
            });
            return attack.bonus;
        }

        #_buildCombatManeuvers(parentGroup) {
            const { actor, actors } = this.actorData;
            if (actors.every((actor) => actor.system.config?.noManeuvers)) return;

            const group = {
                id: 'combat-maneuvers',
                name: Utils.localize('categories.combatManeuvers'),
                type: 'system-derived',
            };
            const maneuvers = pf1.registry.actions.maneuver.map(({ id, img, name }) => ({
                id: `combat-cmb-${id}`,
                img,
                name,
                encodedValue: this.#_encodeData(ROLL_TYPE.cmb, id),
            }));
            const collator = pf1.utils.i18n.sortCollator;
            maneuvers.sort((a, b) => collator.compare(a.name, b.name));

            this.addGroup(group, parentGroup);
            this.addActions([{
                id: 'combat-cmb',
                name: Utils.localize('actions.genericCombatManeuver'),
                encodedValue: this.#_encodeData(ROLL_TYPE.cmb),
                info1: this.#modToInfo(actor.system.attributes.cmb.total),
            }, ...maneuvers], group);
        }

        #knownBuffTypeMap = {
            'temp': GROUP_MAP.buffs.groups.temporary,
            'spell': GROUP_MAP.buffs.groups.spell,
            'item': GROUP_MAP.buffs.groups.item,
            'feat': GROUP_MAP.buffs.groups.feat,
            'perm': GROUP_MAP.buffs.groups.permanent,
            'misc': GROUP_MAP.buffs.groups.miscellaneous,
        }
        async #_buildBuffs() {
            if (this.actorData.isMulti) {
                return;
            }

            const mapBuff = (buff) => ({
                cssClass: 'toggle' + (buff.isActive ? ' active' : ''),
                encodedValue: this.#_encodeData(ROLL_TYPE.buff, buff.id, { enable: !buff.isActive }),
                id: buff.id,
                img: buff.img,
                name: buff.name,
            });

            const addBuffs = (subType, group) => {
                const buffs = this.actorData.actor.itemTypes.buff
                    .filter((buff) => buff.subType === subType)
                    .map(mapBuff);
                this.addActions(buffs, group);
            };

            const { groups } = GROUP_MAP.buffs;

            Object.entries(this.#knownBuffTypeMap).forEach(([subType, group]) => addBuffs(subType, group));
            Object.keys(pf1.config.buffTypes).filter(x => !Object.keys(this.#knownBuffTypeMap).includes(x)).forEach((subType) => {
                const group = {
                    id: `${GROUP_MAP.buffs.id}-${subType}`,
                    name: pf1.config.buffTypes[subType],
                    type: 'system-derived',
                };
                addBuffs(subType, group);
            });

            const withActions = this.actorData.actor.itemTypes.buff
                .filter((buff) => buff.isActive && Utils.getItemActions(buff).length > 0);
            await this.#_addItemActions(withActions, groups.actions, { actionLayout: 'onlyActions' });
        }

        async #_buildFeatures() {
            if (this.actorData.isMulti) {
                return;
            }

            var builds = Object.values(GROUP_MAP.features.groups)
                .map((group) => this.#_buildFilteredItemActions(group, Settings.showPassiveFeatures));
            await Promise.all(builds);
        }

        async #_buildOtherItems() {
            if (this.actorData.isMulti) {
                return;
            }

            await this.#_buildFilteredItemActions(GROUP_MAP.other.groups.other, Settings.showPassiveFeatures || Settings.showPassiveInventory);
        }

        async #_buildInventory() {
            if (this.actorData.isMulti) {
                return;
            }

            var builds = Object.values(GROUP_MAP.inventory.groups)
                .map((group) => this.#_buildFilteredItemActions(group, Settings.showPassiveInventory));
            await Promise.all(builds);
        }

        #toSignedString = (mod) => !mod ? '±0' : mod > 0 ? `+${mod}` : `${mod}`;
        #modToInfo = (mod) => Settings.showModifiers && this.actorData.isSingle ? { class: 'roll-modifier', text: this.#toSignedString(mod) } : undefined;

        async #_buildSkills() {
            const skillGroup = GROUP_MAP.skills.groups.skills;
            const { actor, actors, isMulti } = this.actorData;

            const actorSkills = isMulti
                ? new Map((await pf1.utils.internal.getSkillSet()).map((skill) => [skill.system.fullIdentifier, skill]))
                : actor.skills;

            const hideUntrained = Settings.hideUntrainedSkills;
            const showFullSubskillNames = Settings.showFullSubskillNames;
            const visibleSkills = Array.from(actorSkills.values()).filter((skill) => {
                const id = skill.system.fullIdentifier;
                const available = isMulti ? actors.map((actor) => actor.skills.get(id)).filter(Boolean) : [skill];
                return available.some(({ system }) => !hideUntrained || !system.rt || system.rank);
            });
            const parentsWithChildren = new Set(visibleSkills.map((skill) => skill.system.grouping).filter(Boolean));

            const skills = [];
            const subs = {};
            for (const skill of visibleSkills) {
                const id = skill.system.fullIdentifier;

                const data = {
                    id,
                    cssClass: !isMulti && skill.system.rt && !skill.system.rank ? 'subtle action-nulled-out' : '',
                    encodedValue: this.#_encodeData(ROLL_TYPE.skill, id),
                    info1: this.#modToInfo(skill.system.mod),
                    name: showFullSubskillNames && skill.system.grouping ? skill.system.fullName : skill.name,
                };

                const parentId = skill.system.grouping || (skill.system.subskills && parentsWithChildren.has(id) ? id : null);
                if (Settings.categorizeSkills && parentId && actorSkills.has(parentId)) {
                    subs[parentId] ||= [];
                    subs[parentId].push(data);
                }
                else {
                    skills.push(data);
                }
            }

            const collator = pf1.utils.i18n.sortCollator;
            const subSkillGroups = Object.entries(subs).sort(([a], [b]) =>
                collator.compare(actorSkills.get(a).name, actorSkills.get(b).name)
            );
            subSkillGroups.forEach(([parentId, subSkills]) => {
                subSkills.sort((a, b) => {
                    const parentOrder = Number(b.id === parentId) - Number(a.id === parentId);
                    return parentOrder || collator.compare(a.name, b.name);
                });

                const subSkillGroup = {
                    id: `${skillGroup.id}-${parentId}`,
                    name: actorSkills.get(parentId).name,
                    type: 'system-derived',
                };

                this.addGroup(subSkillGroup, skillGroup);
                this.addActions(subSkills, subSkillGroup);
            });

            skills.sort((a, b) => collator.compare(a.name, b.name));
            this.addActions(skills, skillGroup);

            // add skill utilities
            {
                const utils = [];
                const areHidden = Settings.hideUntrainedSkills;
                utils.push(areHidden ? {
                    id: 'util-makeVisible',
                    name: Utils.localize('actions.toggleUntrainedSkillsDisabled'),
                    tooltip: { content: Utils.localize('tooltips.toggleUntrainedSkills') },
                    encodedValue: this.#_encodeData(ROLL_TYPE.toggleUntrainedSkills),
                } : {
                    id: 'util-makeInvisible',
                    name: Utils.localize('actions.toggleUntrainedSkillsEnabled'),
                    tooltip: { content: Utils.localize('tooltips.toggleUntrainedSkills') },
                    encodedValue: this.#_encodeData(ROLL_TYPE.toggleUntrainedSkills),
                });

                const showGrouped = Settings.categorizeSkills;
                utils.push(showGrouped ? {
                    id: 'util-groupSkills',
                    name: Utils.localize('actions.categorizeSkillsEnabled'),
                    tooltip: { content: Utils.localize('tooltips.toggleCategorizeSkills') },
                    encodedValue: this.#_encodeData(ROLL_TYPE.toggleCategorizeSkills),
                } : {
                    id: 'util-ungroupSkills',
                    name: Utils.localize('actions.categorizeSkillsDisabled'),
                    tooltip: { content: Utils.localize('tooltips.toggleCategorizeSkills') },
                    encodedValue: this.#_encodeData(ROLL_TYPE.toggleCategorizeSkills),
                });

                utils.push({
                    id: 'util-toggleFullSubskillNames',
                    name: Utils.localize(showFullSubskillNames ? 'actions.useShortSubskillName' : 'actions.useFullSubskillName'),
                    tooltip: { content: Utils.localize('tooltips.toggleFullSubskillNames') },
                    encodedValue: this.#_encodeData(ROLL_TYPE.toggleFullSubskillNames),
                });

                this.addActions(utils, GROUP_MAP.skills.groups.utils);
            }
        }

        async #_buildConditions() {
            const actions = pf1.registry.conditions.contents.map(({ id, name, texture }) => {
                const isEnabled = this.actorData.actors.every((actor) => actor.statuses.has(id));
                return {
                    cssClass: 'toggle' + (isEnabled ? ' active' : ''),
                    encodedValue: this.#_encodeData(ROLL_TYPE.condition, id, { enable: !isEnabled }),
                    id,
                    img: texture,
                    name,
                };
            });

            this.addActions(actions, GROUP_MAP.conditions.groups.conditions);
        }

        #_isPreparedSpell = ({ system }) => system.atWill || system.preparation.max > 0;

        async #_buildSpells() {
            if (this.actorData.isMulti) {
                return;
            }

            const spellGroup = GROUP_MAP.spells.groups.spells;

            const spellbookKeys = Object.keys(this.actorData.actor.system.spells);
            const spellbooks = this.actorData.actor.system.spells;

            const levels = Array.from(Array(10).keys());

            for (const key of spellbookKeys) {
                const spellbook = spellbooks[key];
                let spellbookGroup = spellGroup;
                if (spellbookKeys.length > 1) {
                    spellbookGroup = {
                        id: `${spellGroup.id}-${key}`,
                        name: spellbook.parent.name,
                        type: 'system-derived',
                        settings: { style: 'tab' },
                    };
                    this.addGroup(spellbookGroup, spellGroup);
                }

                // todo add roll icons
                const basicActions = [
                    {
                        id: `casterLevel-${key}`,
                        name: Utils.localize('PF1.CasterLevel.Check'),
                        encodedValue: this.#_encodeData(ROLL_TYPE.casterLevel, 'casterLevel', { book: key }),
                    },
                    {
                        id: `concentration-${key}`,
                        name: Utils.localize('PF1.Concentration.Check.Label'),
                        encodedValue: this.#_encodeData(ROLL_TYPE.concentration, 'concentration', { book: key }),
                    },
                ];
                this.addActions(basicActions, spellbookGroup);

                const isPrepared = this.#_isPreparedSpell;
                let prepFilter;
                switch (Settings.spellPreparation) {
                    case 'allSpells':
                        prepFilter = (_spell) => true;
                        break;
                    case 'allPrepared':
                        prepFilter = isPrepared;
                        break;
                    case 'onlyRemaining':
                    default:
                        prepFilter = (spell) => spell.canUse && (!spellbook.spontaneous || spell.system.atWill
                            || spell.system.usesSpellPoints || spell.system.level === 0 || !!spellbook.levels[spell.system.level]?.value);
                        break;
                }

                const bookSpells = spellbook.items.filter((spell) => prepFilter(spell));

                for (const level of levels) {
                    const levelGroup = {
                        id: `${spellbookGroup.id}-${level}`,
                        name: Utils.localize(`PF1.SpellLevels.${level}`),
                        type: 'system-derived',
                    };

                    const spellLevel = spellbook.levels[level];
                    if (level && spellbook.spontaneous && !spellbook.spellPoints.enabled && spellLevel?.max) {
                        levelGroup.info1 = { text: `${spellLevel.value || 0}/${spellLevel.max}` };
                    }

                    this.addGroup(levelGroup, spellbookGroup);

                    const itemChargeInfo = (spell) => spellbook.spontaneous
                        ? {}
                        : { text: spell.maxCharges === Number.POSITIVE_INFINITY ? '' : `${spell.charges}/${spell.maxCharges}` };

                    const levelSpells = bookSpells.filter((item) => item.system.level === level);
                    const actionOptions = { itemChargeInfo, actionChargeInfo: () => ({}) };
                    await this.#_addItemActions(levelSpells.filter(isPrepared), levelGroup, actionOptions);

                    const unprepared = levelSpells.filter((spell) => !isPrepared(spell));
                    if (unprepared.length) {
                        const unpreparedGroup = {
                            id: `${levelGroup.id}-unprepared`,
                            name: Utils.localize('PF1.Unprepared'),
                            type: 'system-derived',
                        };
                        this.addGroup(unpreparedGroup, levelGroup);
                        await this.#_addItemActions(unprepared, unpreparedGroup, actionOptions);
                    }
                }
            }
        }

        /**
         * @param {{id: string, name: string, filter: (item: ItemPF) => booelean}} parentGroup
         * @param {boolean} includeUnusable
         */
        async #_buildFilteredItemActions(parentGroup, includeUnusable = false) {
            if (this.actorData.isMulti) {
                return;
            }

            const { filter } = parentGroup;

            const filtered = this.actorData.items.filter(filter);
            await this.#_addItemActions(filtered, parentGroup);

            if (includeUnusable) {
                const unusable = this.actorData.unusableItems.filter(filter);
                const itemGroup = {
                    id: `${parentGroup.id}-unusable`,
                    name: Utils.localize('PF1.Activation.Types.passive.many'),
                    type: 'system-derived',
                };
                this.addGroup(itemGroup, parentGroup);
                await this.#_addItemActions(unusable, itemGroup);
            }
        }

        #_encodeData = (
            rollType,
            actionId,
            extraData = {},
        ) => JSON.stringify({
            rollType,
            actionId,
            actorId: this.actorData.isMulti ? '' : this.actorData.actorId,
            tokenId: this.actorData.isMulti ? '' : this.actorData.tokenId,
            isMulti: this.actorData.isMulti,
            ...extraData,
        });

        /**
         * @param {Array<Item>} items
         * @param {object} parentGroupData
         * @param {object} [options]
         * @param {(item: Item) => string} [options.itemChargeInfo]
         * @param {(action: Action) => Promise<{ text: string, class?: string }>} [options.actionChargeInfo]
         * @param {'onlyItems' | 'onlyActions' | 'categorized'} [options.actionLayout]
         * @returns {Promise}
         */
        async #_addItemActions(
            items,
            parentGroupData, {
                itemChargeInfo = null,
                actionChargeInfo = null,
                actionLayout = Settings.actionLayout,
            } = {}) {
            if (this.actorData.isMulti) {
                return;
            }

            const info1 = (_item) => ({});
            const info2 = (_item) => ({});

            itemChargeInfo ??= (item) => item.maxCharges && item.maxCharges !== Number.POSITIVE_INFINITY
                ? { text: `${item.charges}/${item.maxCharges}`, class: 'pf-icon pf-battery-pack item-info' }
                : {};
            actionChargeInfo ??= async (action) => {
                const { self } = action.uses;
                const cost = (await action.getChargeCost())?.total;
                const values = [];
                if (cost) {
                    values.push(cost);
                }
                if (action.isSelfCharged && self.max) {
                    values.push(`${self.value}/${self.max}`)
                }
                return values.length ? { text: values.join(', '), class: 'pf-icon pf-battery-pack' } : {};
            }

            const itemActionStatus = (item, action) => {
                const isSpell = item.type === 'spell';
                if (isSpell && !this.#_isPreparedSpell(item)) return { cssClass: 'subtle' };

                const spellExpended = isSpell && item.charges <= 0 && (!item.canUse || item.hasFiniteCharges);
                const itemExpended = item.isCharged && item.charges <= 0;
                const actions = action ? [action] : Utils.getItemActions(item);
                const actionsExpended = actions.length ? actions.every((entry) =>
                    (itemExpended || (entry.isSelfCharged && entry.uses.self.value <= 0)) && entry.autoDeductCharges
                ) : itemExpended;
                if (spellExpended || actionsExpended) {
                    return {
                        cssClass: 'subtle',
                        tooltip: { content: Utils.localize('tooltips.noUsesRemaining') },
                    };
                }

                return isSpell && !item.canUse ? { cssClass: 'subtle' } : {};
            };

            const mapItemToAction = (item, idType) => ({
                ...itemActionStatus(item),
                id: `${item.id}-${idType}-${item.id}`,
                img: item.img,
                name: item.name,
                encodedValue: this.#_encodeData(ROLL_TYPE.item, item.id),
                info1: info1(item),
                info2: info2(item),
                info3: itemChargeInfo(item),
            });
            const mapSubActionToAction = async (item, action, idType, { name } = { name: action.name }) => ({
                ...itemActionStatus(item, action),
                id: `${idType}-${item.id}-${action.id}`,
                img: action.img || item.img,
                name,
                encodedValue: this.#_encodeData(ROLL_TYPE.item, item.id, { subActionId: action.id }),
                info1: info1(item),
                info2: info2(item),
                info3: await actionChargeInfo(action),
            });

            switch (actionLayout) {
                case 'onlyItems': {
                    const actions = items.map((item) => mapItemToAction(item, 'onlyItems'));
                    this.addActions(actions, parentGroupData);
                } break;
                case 'onlyActions': {
                    const actions = await Promise.all(items.flatMap((item) => (Utils.getItemActions(item).length > 1 || item.type === 'buff')
                        ? Utils.getItemActions(item).map((action) => mapSubActionToAction(item, action, 'onlyActions', { name: `${item.name} - ${action.name}` }))
                        : mapItemToAction(item, 'onlyActions'))
                    );
                    this.addActions(actions, parentGroupData);
                } break;
                case 'categorized':
                default: {
                    for (const item of items) {
                        if (Utils.getItemActions(item).length > 1) {
                            const subActions = await Promise.all(item.actions.map((action) => mapSubActionToAction(item, action, 'categorized')));

                            const groupData = {
                                id: `${parentGroupData.id}-${item.id}`,
                                info1: itemChargeInfo(item),
                                name: item.name,
                                type: 'system-derived',
                            };
                            this.addGroup(groupData, parentGroupData);
                            this.addActions(subActions, groupData);
                        }
                        else {
                            // has a use script call or a single action
                            const action = mapItemToAction(item, 'categorized');
                            this.addActions([action], parentGroupData);
                        }
                    }
                } break;
            }
        }
    }
});
