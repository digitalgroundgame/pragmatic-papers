import type { CollectionBeforeChangeHook, CollectionConfig } from "payload"
import { mediaVariant } from "@/utilities/mediaVariant"
import {
  protectPublishedMedia,
  protectPublishedMediaFromTrash,
} from "./hooks/protectPublishedMedia"

import {
  FixedToolbarFeature,
  InlineToolbarFeature,
  lexicalEditor,
} from "@payloadcms/richtext-lexical"
import path from "path"
import { fileURLToPath } from "url"

import { staff } from "@/access/collections"
import { deleteMediaAccess, isCreatedByOrEditor, readUntrashed } from "@/access/policies"

import type { Media as MediaType } from "@/payload-types"
import { regenerateBlurHandler } from "./endpoints/regenerateBlur"
import { detachHandler } from "./endpoints/detach"
import { referencesHandler } from "./endpoints/references"
import { redirectToStorage } from "./endpoints/redirectToStorage"
import { generateBlurDataUrl } from "./hooks/generateBlurDataUrl"
import { revalidateMediaUsers } from "./hooks/revalidateMediaUsers"
import { attributeUnsplashPhoto } from "./hooks/attributeUnsplashPhoto"
import { unsplashFileHandler, unsplashSearchHandler } from "./endpoints/unsplash"
import { validateAlt } from "./validateAlt"
import { grantPublicProfile } from "@/collections/Users/hooks/grantPublicProfile"
import { updateProfileImageURLs } from "@/collections/Users/avatar"

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export const Media: CollectionConfig = {
  slug: "media",
  // Deleting moves a document to the trash, to restore or delete for good (`@/access/trash`).
  trash: true,
  endpoints: [
    {
      path: "/unsplash/search",
      method: "get",
      handler: unsplashSearchHandler,
    },
    {
      path: "/unsplash/:photoId/file",
      method: "get",
      handler: unsplashFileHandler,
    },
    {
      path: "/:id/regenerate-blur",
      method: "post",
      handler: regenerateBlurHandler,
    },
    {
      path: "/:id/references",
      method: "get",
      handler: referencesHandler,
    },
    {
      path: "/:id/detach",
      method: "post",
      handler: detachHandler,
    },
  ],
  access: {
    create: staff,
    delete: deleteMediaAccess,
    read: readUntrashed,
    update: isCreatedByOrEditor,
  },
  admin: {
    group: "Content",
    defaultColumns: ["filename", "alt", "caption"],
  },
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: "Content",
          fields: [
            {
              name: "alt",
              type: "text",
              label: "Alt text",
              validate: validateAlt,
              admin: {
                description:
                  "What the image shows, for readers who can't see it. Required for images.",
              },
            },
            {
              name: "caption",
              type: "richText",
              editor: lexicalEditor({
                features: ({ rootFeatures }) => {
                  return [...rootFeatures, FixedToolbarFeature(), InlineToolbarFeature()]
                },
              }),
            },
            {
              name: "blurDataURL",
              type: "text",
              label: "Blur Placeholder",
              admin: {
                components: {
                  Field: "@/collections/Media/components/BlurDataURLField#BlurDataURLField",
                },
                description: "Base64 encoded blur placeholder (auto-generated)",
              },
            },
            {
              name: "createdBy",
              type: "relationship",
              relationTo: "users",
              access: {
                update: () => false,
              },
              admin: {
                readOnly: true,
                hidden: true,
              },
            },
            {
              name: "narrator",
              type: "relationship",
              relationTo: "users",
              filterOptions: {
                roles: {
                  in: ["narrator"],
                },
              },
              admin: {
                description: "User who recorded this narration",
                // Hidden for non-audio uploads by the component itself, which can see a
                // pending file that an `admin.condition` cannot.
                components: {
                  Field: "@/collections/Media/components/NarratorField#NarratorField",
                },
              },
            },
            {
              name: "duration",
              type: "number",
              admin: {
                description: "Duration in seconds (auto-populated from the audio file)",
                components: {
                  Field: "@/collections/Media/components/DurationField#DurationField",
                },
              },
            },
          ],
        },
        {
          label: "References",
          fields: [
            {
              name: "references",
              type: "ui",
              admin: {
                components: {
                  Field: "@/collections/Media/components/ReferencesView#ReferencesView",
                },
              },
            },
          ],
        },
      ],
    },
    // The s3Storage plugin stores each upload's object key here, but only injects the
    // field when storage is enabled, which never happens locally (USE_LOCAL_STORAGE=true).
    // Declaring it keeps the column in the schema in every environment so push and
    // generated migrations stay in sync with prod.
    // Set by the upload controls' "Search Unsplash" when the file came from Unsplash;
    // `attributeUnsplashPhoto` credits the photographer from it. The component renders
    // nothing: it clears the id when that file is swapped for another.
    {
      name: "unsplashId",
      type: "text",
      admin: {
        components: {
          Field: "@/collections/Media/components/Unsplash/UnsplashIdField#UnsplashIdField",
        },
      },
    },
    {
      name: "_objectKey",
      type: "text",
      admin: {
        readOnly: true,
        hidden: true,
      },
    },
  ],
  hooks: {
    beforeDelete: [protectPublishedMedia],
    beforeValidate: [attributeUnsplashPhoto],
    beforeChange: [
      protectPublishedMediaFromTrash,
      (args: Parameters<CollectionBeforeChangeHook<MediaType>>[0]): Partial<MediaType> | void => {
        const { req, operation, data } = args
        if (operation === "create") {
          if (req.user) {
            data.createdBy = req.user.id
            return data
          }
        }
      },
      generateBlurDataUrl,
    ],
    afterChange: [
      grantPublicProfile<MediaType>((doc) => doc.narrator),
      updateProfileImageURLs,
      revalidateMediaUsers,
    ],
  },
  upload: {
    admin: {
      components: {
        // "Search Unsplash" beside "Paste URL"; renders nothing when Unsplash isn't set up.
        controls: ["@/collections/Media/components/Unsplash#UnsplashControl"],
      },
    },
    // Upload to the public/media directory in Next.js making them publicly accessible even outside of Payload
    staticDir: path.resolve(dirname, "../../../public/media"),
    adminThumbnail: ({ doc }: { doc: Partial<MediaType> }) =>
      mediaVariant(doc, "thumbnail")?.url || "",
    formatOptions: {
      format: "webp",
    },
    focalPoint: true,
    // Disable local storage when NOT using local storage (i.e., when using S3)
    // For staging/preview: set USE_LOCAL_STORAGE=true to enable local file system
    // For production: set USE_LOCAL_STORAGE=false to use S3 and disable local storage
    disableLocalStorage: process.env.USE_LOCAL_STORAGE !== "true",
    handlers: [redirectToStorage],
    imageSizes: [
      {
        name: "thumbnail",
        width: 300,
        formatOptions: {
          format: "webp",
        },
        withoutEnlargement: false,
      },
      {
        name: "square",
        width: 500,
        height: 500,
        formatOptions: {
          format: "webp",
        },
        withoutEnlargement: false,
      },
      {
        name: "small",
        width: 600,
        formatOptions: {
          format: "webp",
        },
        withoutEnlargement: false,
      },
      {
        name: "medium",
        width: 900,
        formatOptions: {
          format: "webp",
        },
        withoutEnlargement: false,
      },
      {
        name: "large",
        width: 1400,
        formatOptions: {
          format: "webp",
        },
        withoutEnlargement: false,
      },
      {
        name: "xlarge",
        width: 1920,
        formatOptions: {
          format: "webp",
        },
        withoutEnlargement: false,
      },
      {
        name: "og",
        width: 1200,
        height: 630,
        crop: "center",
        formatOptions: {
          format: "jpeg",
        },
        withoutEnlargement: false,
      },
    ],
  },
}
