import type { PanelBlock, Topic } from "@/payload-types"
import type { Payload } from "payload"

import { TOPIC_OWN_ASIDE } from "./layouts"

export interface SeedTopicConfig {
  name: string
  description?: string
  /** Panels of its own instead of the Topics page's template; empty for none. */
  aside?: Pick<PanelBlock, "blockType" | "source" | "title">[]
}

const defaultTopics: SeedTopicConfig[] = [
  {
    name: "Politics",
    description: "literally a statement of fact but ok.",
    aside: TOPIC_OWN_ASIDE,
  },
  {
    name: "Memes",
    description:
      "Research and commentary on internet culture, virality, and digital communication.",
  },
  {
    name: "Cognitive Science",
    description: "Cross-disciplinary work on mind, behavior, and the science of thought.",
  },
  {
    name: "Philosophy",
    description: "Foundational questions about existence, knowledge, and ethics.",
  },
  {
    name: "Ethics",
    description: "Moral philosophy and the study of right conduct.",
  },
  {
    name: "Epistemology",
    description: "The nature of knowledge, belief, and justified true belief.",
    aside: [],
  },
  {
    name: "Neuroscience",
    description: "The science of the brain and nervous system.",
  },
  {
    name: "Digital Culture",
    description: "How technology shapes society, identity, and communication.",
  },
  {
    name: "Social Media",
    description: "Platforms, influence, and the economics of attention.",
  },
  {
    name: "Identity",
    description: "Personal identity, self, and continuity across time and change.",
  },
  {
    name: "Humor",
    description: "The philosophy and psychology of humor, irony, and comedy.",
  },
]

const toSlug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

export const createTopics = async (
  payload: Payload,
  topicsToCreate: SeedTopicConfig[] = defaultTopics,
  context: Record<string, unknown> = {},
): Promise<Topic[]> => {
  const topics: Topic[] = []

  for (const topic of topicsToCreate) {
    const createdTopic = await payload.create({
      collection: "topics",
      context,
      draft: false,
      data: {
        name: topic.name,
        description: topic.description,
        slug: toSlug(topic.name),
        ...(topic.aside && { customAside: true, aside: topic.aside }),
      },
    })
    topics.push(createdTopic)
  }

  return topics
}
