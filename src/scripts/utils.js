import { MODULE } from './constants.js'

export class Utils {
    static isEmptyObject = (obj) => !Object.keys(obj).length;

    static localize = (key, opts = {}) => {
        const myKey = `${MODULE.ID}.${key}`;
        const value = Utils.isEmptyObject(opts)
            ? (game.i18n.localize(myKey) === myKey ? game.i18n.localize(key) : game.i18n.localize(myKey))
            : (game.i18n.format(myKey, opts) === myKey ? game.i18n.format(key, opts) : game.i18n.format(myKey, opts));

        if ([key, myKey].includes(value)) {
            console.error(`Missing localization for key: ${key} // ${myKey}`);
        }

        return value;
    }

    static getItemActions = (item) => {
        return item.actions.contents;
    }

    /**
     * Get actor from the token or actor object
     * @param {string} actorId The actor id
     * @param {string} tokenId The token id
     * @returns {object}       The actor
     */
    static getActor(actorId, tokenId) {
        let token = null
        if (tokenId) token = canvas.tokens.placeables.find((token) => token.id === tokenId)
        if (token) return token.actor
        return game.actors.get(actorId)
    }

    /**
     * Get item from the actor object
     * @param {object} actor  The actor
     * @param {string} itemId The item id
     * @returns {object}      The item
     */
    static getItem(actor, itemId) {
        return actor?.items.get(itemId)
    }

    /**
     * Get token
     * @param {string} tokenId The token id
     * @returns {object}       The token
     */
    static getToken(tokenId) {
        return canvas.tokens.placeables.find((token) => token.id === tokenId)
    }

    static getCombatants(combat, tokens, actor) {
        if (!combat) return [];

        if (tokens.length) {
            const documents = new Set(tokens.filter((token) => token.actor).map((token) => token.document));
            return combat.combatants.filter((combatant) => documents.has(combatant.token));
        }

        return actor?.id ? combat.combatants.filter((combatant) => combatant.actor === actor) : [];
    }
}
