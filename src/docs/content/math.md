---
title: Write math in an article
navTitle: Math
summary: Math is written in LaTeX, inline in a sentence or centred on its own line, with a plain-words description for screen readers and narration.
publishedAt: 2025-07-02
revisedAt: 2026-12-27
heroImage: math-hero.webp
heroAlt: A Math block showing the equation a squared plus b squared equals c squared
audience: [writer, editor]
---

## Reading

Formulas are typeset as they would be in print. A short one sits in a sentence, like <inlineMathBlock description="a squared plus b squared equals c squared">a^2 + b^2 = c^2</inlineMathBlock>, and a longer one gets a line of its own:

<displayMathBlock description="the quadratic formula: x equals minus b, plus or minus the square root of b squared minus 4 a c, all over 2 a">
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
</displayMathBlock>

Screen readers read each formula's description rather than its symbols.

## Writing

Math is written in LaTeX. There are two blocks:

- **Inline Math Block** sits inside a sentence, like a word.
- **Display Math Block** goes on its own line, centred, for longer equations. It's in the block menu with the other blocks.

Fill in **Math Expression** with the LaTeX. Use **Description** to say what the formula is in plain words: screen readers and the narration voice read it instead of the symbols.
