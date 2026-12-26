import type { CollectionBeforeDeleteHook, CollectionConfig } from "payload"

import { addSettingsTab } from "@/utilities/addSettingsTab"
import { isPluginOn, registerPlugin } from "@/utilities/registerPlugin"
import { startWithUsersDefault } from "@/utilities/startWithUsersDefault"

import {
  COMMENTING_FIELD,
  commentingField,
  DEFAULT_COMMENTING_FIELD,
  defaultCommentingField,
} from "./commenting"
import { commentsCollection } from "./collections/Comments"
import { violationsCollection } from "./collections/Violations"
import { deleteAuthorsComments, deleteCommentsOnTarget } from "./hooks/deleteCommentsOn"
import { firstCommentedField } from "./hooks/firstCommented"
import { settingsTab } from "./settings"
import type { CommentAuthor, CommentsPluginConfig, ResolvedCommentsConfig } from "./types"

export { countLinks } from "./checks"
export { commentingOf, COMMENTING, COMMENTING_FIELD, type Commenting } from "./commenting"
export { lockFor } from "./lock"
export type {
  AuthorDisplay,
  BadgeInfo,
  CommentAuthor,
  CommentCheck,
  CommentSettings,
  CommentThread,
  CommentViewer,
  CommentsPluginConfig,
  PublicComment,
  SignInProvider,
} from "./types"

const defaultDescribeAuthor = (author: CommentAuthor) => ({
  name: typeof author.name === "string" && author.name ? author.name : "Anonymous",
  image: null,
  badge: null,
})

/**
 * Comments on a collection's documents, with replies, checks that hold suspect comments back,
 * and violations that stop repeat offenders commenting for a while.
 *
 * The plugin doesn't sign anyone in: `currentUser` says who is asking, however the site knows
 * them. Pages don't render comments; they load them from `/api/comments/thread/:id`, so a page
 * stays one cached copy for everyone. Moderators hide, restore and delete comments and manage
 * violations in the admin; admins set the reply depth and the checks in its settings global.
 */
export const commentsPlugin = registerPlugin<CommentsPluginConfig>({
  slug: "comments",
  manifest: {
    name: "Comments",
    source: "src/plugins/comments",
    description:
      "Comments under articles, with replies, checks that hold suspect comments back and violations that stop repeat offenders. Moderators work in Content → Comments and System → Violations; admins set the rules in System → Settings.",
    beta: { info: "Comments are in beta: we're still trying them out, so they may change." },
    switch: {
      label: "Comments",
      description:
        "The Comments section under each article, and sign-ups: readers make an account by signing in to comment. Needs Single sign-on on too.",
      defaultValue: false,
    },
    privacy: {
      readers: [
        {
          data: "Your comments",
          purpose: "What you write under articles, and when.",
          stored:
            "Kept in our database. Anyone can read a published comment, with your name and picture.",
          kept: "Until you delete your account, or the article is deleted.",
          control:
            "Deleting your account removes the words of your comments and your name from them. Replies stay.",
        },
        {
          data: "Moderation",
          purpose:
            "Why a comment of yours was held or hidden, and any block on commenting, to keep the discussion civil.",
          stored: "Kept in our database. Only our moderators see it.",
          kept: "Until you delete your account.",
          control: "It's deleted with your account.",
        },
      ],
      storage: [
        {
          name: "pp-comments-sort",
          purpose: "Remembers how you sort comments.",
          lasts: "Until you clear it",
        },
        {
          name: "pp-comments-seed",
          purpose: "Keeps shuffled comments in the same order while you read.",
          lasts: "Until you clear it",
        },
      ],
    },
  },
  plugin: ({ config, plugins: _plugins, ...options }) => {
    const comments: ResolvedCommentsConfig = {
      targetSlug: "articles",
      authorsSlug: "users",
      settingsSlug: "site-settings",
      authorFields: ["name"],
      describeAuthor: defaultDescribeAuthor,
      authorBadges: async () => new Map(),
      targetWriters: async () => [],
      commentingEditors: () => false,
      writes: () => true,
      checks: [],
      isVerified: (author) => author.emailVerified === true,
      signInProviders: () => [],
      maxLength: 2000,
      cooldownSeconds: 20,
      newCommenterDays: 7,
      newMemberDays: 30,
      ...options,
      adminGroups: {
        comments: "Content",
        violations: "System",
        ...options.adminGroups,
      },
      enabled: ({ payload }) => isPluginOn(options.enabled, payload),
    }

    const collection = commentsCollection(comments)
    const withHook = (target: CollectionConfig, hook: CollectionBeforeDeleteHook) => ({
      ...target,
      hooks: { ...target.hooks, beforeDelete: [...(target.hooks?.beforeDelete ?? []), hook] },
    })
    const collections = [
      ...(config.collections ?? []).map((existing): CollectionConfig => {
        if (existing.slug === comments.targetSlug) {
          const target = withHook(existing, deleteCommentsOnTarget(comments))
          const start = startWithUsersDefault({
            field: COMMENTING_FIELD,
            userField: DEFAULT_COMMENTING_FIELD,
            usersSlug: comments.authorsSlug,
          })
          return {
            ...target,
            fields: [...target.fields, commentingField(comments)],
            hooks: {
              ...target.hooks,
              beforeOperation: [...(target.hooks?.beforeOperation ?? []), start],
            },
          }
        }
        if (existing.slug === comments.authorsSlug) {
          const authors = withHook(existing, deleteAuthorsComments)
          return {
            ...authors,
            fields: [...authors.fields, firstCommentedField(), defaultCommentingField(comments)],
          }
        }
        return existing
      }),
      options.disabled ? { ...collection, endpoints: [] } : collection,
      violationsCollection(comments),
    ]

    return {
      ...addSettingsTab(config, comments.settingsSlug, settingsTab(comments)),
      collections,
    }
  },
})
