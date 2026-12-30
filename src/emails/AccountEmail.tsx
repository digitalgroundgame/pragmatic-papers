import { render } from "@react-email/render"
import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Tailwind,
  Text,
} from "react-email"
import * as React from "react"

/** The site's AA fill for white text (`--brand-fill`), as hex: mail clients don't read oklch. */
const BRAND_FILL = "#e0330f"

export interface AccountEmailProps {
  /** The inbox's one-line summary, after the subject. */
  preview: string
  heading: string
  /** What happened and what the button does. */
  intro: string
  action: { label: string; url: string }
  /** What to do if it wasn't them. */
  outro: string
  siteUrl: string
}

/**
 * A message about someone's account (a password reset, an address to confirm): the newsletter's
 * logo and type, a heading, a line, one button, and the link spelled out for clients that
 * hide buttons. The words are passed in, so a person writes them.
 */
export function AccountEmail({
  preview,
  heading,
  intro,
  action,
  outro,
  siteUrl,
}: AccountEmailProps): React.ReactElement {
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      {/* React Email's default scale: `rounded-md` is 6px, the site's `rounded-sm`. */}
      <Tailwind>
        <Body className="bg-white font-sans">
          <Container className="mx-auto max-w-[560px] px-5 py-8">
            <Link href={siteUrl}>
              <Img
                src={`${siteUrl}/the-pragmatic-papers-logo-dark.png`}
                alt="The Pragmatic Papers"
                width="256"
                height="28"
              />
            </Link>
            <Section className="mt-8">
              <Text className="my-0 text-2xl font-bold text-black">{heading}</Text>
              <Text className="my-4 text-base leading-relaxed text-black">{intro}</Text>
              <Button
                href={action.url}
                className="rounded-md px-5 py-3 text-center text-base font-medium text-white no-underline"
                style={{ backgroundColor: BRAND_FILL }}
              >
                {action.label}
              </Button>
              <Text className="mt-6 mb-0 text-sm text-neutral-600">
                Or paste this link into your browser:
              </Text>
              <Link href={action.url} className="text-sm break-all" style={{ color: BRAND_FILL }}>
                {action.url}
              </Link>
            </Section>
            <Hr className="my-8 border-neutral-200" />
            <Text className="my-0 text-sm text-neutral-600">{outro}</Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  )
}

/** The email's HTML and its plain-text twin, for an adapter's `html` and `text`. */
export async function renderAccountEmail(
  props: AccountEmailProps,
): Promise<{ html: string; text: string }> {
  const element = <AccountEmail {...props} />
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })])
  return { html, text }
}

export default AccountEmail
