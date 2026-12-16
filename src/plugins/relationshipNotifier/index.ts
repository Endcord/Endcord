/*
 * Endcord, a Discord client mod
 * Copyright (c) 2023 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";

import { onChannelDelete, onGuildDelete, onRelationshipRemove, removeFriend, removeGroup, removeGuild } from "./functions";
import settings from "./settings";
import { syncAndRunChecks, syncFriends, syncGroups, syncGuilds } from "./utils";

type AnyFn = (...args: unknown[]) => unknown;
type ActionModule = Record<string, AnyFn | undefined>;

const RelationshipActions: ActionModule = findByPropsLazy("removeRelationship", "addRelationship");
const GuildActions: ActionModule = findByPropsLazy("leaveGuild");
const PrivateChannelActions: ActionModule = findByPropsLazy("closePrivateChannel");

const originals: Array<{ mod: ActionModule; key: string; fn: AnyFn; }> = [];

function wrapAction(mod: ActionModule, key: string, onCall: (id: string) => void) {
    const orig = mod?.[key];
    if (typeof orig !== "function") return;
    originals.push({ mod, key, fn: orig });
    mod[key] = function (this: unknown, id: unknown, ...rest: unknown[]) {
        if (typeof id === "string") onCall(id);
        return orig.apply(this, [id, ...rest]);
    };
}

function unwrapActions() {
    while (originals.length) {
        const { mod, key, fn } = originals.pop()!;
        mod[key] = fn;
    }
}

export default definePlugin({
    name: "RelationshipNotifier",
    description: "Notifies you when a friend, group chat, or server removes you.",
    tags: ["Friends", "Notifications"],
    authors: [Devs.rootpoi],
    settings,

    flux: {
        GUILD_CREATE: syncGuilds,
        GUILD_DELETE: onGuildDelete,
        CHANNEL_CREATE: syncGroups,
        CHANNEL_DELETE: onChannelDelete,
        RELATIONSHIP_ADD: syncFriends,
        RELATIONSHIP_UPDATE: syncFriends,
        RELATIONSHIP_REMOVE(e) {
            onRelationshipRemove(e);
            syncFriends();
        },
        CONNECTION_OPEN: syncAndRunChecks
    },

    async start() {
        wrapAction(RelationshipActions, "removeRelationship", removeFriend);
        wrapAction(GuildActions, "leaveGuild", removeGuild);
        wrapAction(PrivateChannelActions, "closePrivateChannel", removeGroup);
        setTimeout(() => {
            syncAndRunChecks();
        }, 5000);
    },

    stop() {
        unwrapActions();
    },

    removeFriend,
    removeGroup,
    removeGuild
});
