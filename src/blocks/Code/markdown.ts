import type { BlockJSX } from "payload"

const LANGUAGES = ["typescript", "javascript", "css"] as const
type Language = (typeof LANGUAGES)[number]

const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language)

/** A fenced code block in a help doc's Markdown: ```typescript, ```javascript or ```css. */
export const codeJSX: BlockJSX = {
  customStartRegex: /^[ \t]*```(\w+)?[ \t]*$/,
  customEndRegex: /^[ \t]*```[ \t]*$/,
  doNotTrimChildren: true,
  export: ({ fields }) => {
    const code = typeof fields.code === "string" ? fields.code : ""
    return "```" + (fields.language ?? "") + "\n" + code + "\n```"
  },
  import: ({ children, openMatch }) => {
    const language = openMatch?.[1]
    return {
      language: isLanguage(language) ? language : "typescript",
      code: children.replace(/^\n/, "").replace(/\n$/, ""),
    }
  },
}
