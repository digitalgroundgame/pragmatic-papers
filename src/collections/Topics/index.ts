import { hideTrashFromReaders, trashOrAdmin } from "@/access/trash"
import { anyone, editor, writerOrEditor } from "@/access/collections"
import {
  MetaDescriptionField,
  MetaImageField,
  MetaTitleField,
  OverviewField,
  PreviewField,
} from "@payloadcms/plugin-seo/fields"
import type { CollectionConfig } from "payload"
import { slugField } from "payload"
import { revalidateNavLinks, revalidateNavLinksDelete } from "@/hooks/revalidateNavLinks"
import { asideField } from "@/blocks/Panel/aside"
import {
  rememberTopicArticles,
  revalidateTopicChange,
  revalidateTopicDelete,
} from "./hooks/revalidateTopic"
import { dropInheritedAside } from "./hooks/dropInheritedAside"

export const Topics: CollectionConfig = {
  slug: "topics",
  // Deleting moves a document to the trash, to restore or delete for good (`@/access/trash`).
  trash: true,
  access: {
    create: writerOrEditor,
    delete: trashOrAdmin(editor),
    read: hideTrashFromReaders(anyone),
    update: editor,
  },
  admin: {
    group: "Content",
    defaultColumns: ["name", "slug", "updatedAt"],
    useAsTitle: "name",
  },
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: "Content",
          fields: [
            {
              name: "name",
              type: "text",
              required: true,
              unique: true,
            },
            {
              name: "description",
              type: "textarea",
              admin: {
                description: "Optional description for this topic",
              },
            },
          ],
        },
        {
          label: "Aside",
          fields: [
            {
              // Off: the topic shows the Topics page's template. On: its own panels below,
              // even none. The buttons in `asideSource` set it.
              name: "customAside",
              type: "checkbox",
              defaultValue: false,
              admin: { hidden: true },
            },
            {
              name: "asideSource",
              type: "ui",
              admin: {
                components: {
                  Field: "@/collections/Topics/components/AsideSource#AsideSource",
                },
              },
            },
            asideField({
              description: "Panels beside this topic's articles. Leave empty for none.",
              admin: { condition: (data) => Boolean(data?.customAside) },
            }),
          ],
        },
        {
          name: "meta",
          label: "SEO",
          fields: [
            OverviewField({
              titlePath: "meta.title",
              descriptionPath: "meta.description",
              imagePath: "meta.image",
            }),
            MetaTitleField({
              hasGenerateFn: true,
            }),
            MetaImageField({
              relationTo: "media",
            }),
            MetaDescriptionField({
              hasGenerateFn: true,
            }),
            PreviewField({
              hasGenerateFn: true,
              titlePath: "meta.title",
              descriptionPath: "meta.description",
            }),
          ],
        },
      ],
    },
    slugField({ useAsSlug: "name" }),
  ],
  hooks: {
    beforeChange: [dropInheritedAside],
    // A nav link can point at a topic.
    afterChange: [revalidateTopicChange, revalidateNavLinks],
    beforeDelete: [rememberTopicArticles],
    afterDelete: [revalidateTopicDelete, revalidateNavLinksDelete],
  },
}
