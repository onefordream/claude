/* Registry of industry/sport modules
 * Golf comes first. Add new ones (e.g. tennis / running / fitness / sales talk / piano ...) with the same shape:
 *   { id, name, tabs, routes, quickActions, entryView, currentIssues, homeStats, consultContext, goalKey, profileFields }
 * The shared core (record notes, goals, AI connection, billing, local storage) works as-is.
 */
import golf from './golf/index.js';

export const VERTICALS = { golf };
export const DEFAULT_VERTICAL = 'golf';
