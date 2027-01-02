/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as arenas from "../arenas.js";
import type * as battles from "../battles.js";
import type * as benchmarks from "../benchmarks.js";
import type * as http from "../http.js";
import type * as matches from "../matches.js";
import type * as profiles from "../profiles.js";
import type * as quota from "../quota.js";
import type * as rooms from "../rooms.js";
import type * as site from "../site.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  arenas: typeof arenas;
  battles: typeof battles;
  benchmarks: typeof benchmarks;
  http: typeof http;
  matches: typeof matches;
  profiles: typeof profiles;
  quota: typeof quota;
  rooms: typeof rooms;
  site: typeof site;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
