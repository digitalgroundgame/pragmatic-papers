import Form from "next/form"

import { CLIENT_NAVIGATION } from "./PrefetchLink"

/**
 * A GET form that opens `action` with its fields in the query. It navigates client-side where
 * links do (`PrefetchLink`), and is a plain `<form>` in the Coolify build. Without JavaScript
 * both submit as a form does.
 */
export const NavigationForm: React.FC<
  Omit<React.ComponentProps<"form">, "action" | "method" | "target" | "encType"> & {
    action: string
  }
> = ({ action, ...props }) =>
  CLIENT_NAVIGATION ? (
    <Form action={action} {...props} />
  ) : (
    <form action={action} method="get" {...props} />
  )
