/** @jsxImportSource @/blocks/blockImages/svg */
import { Megaphone } from "lucide"

import { type BlockPicker, BRAND, Button, Card, Heading, Line } from "@/blocks/blockImages/shapes"

const thumbnail = (
  <Card x={50} y={80} w={380} h={160}>
    <rect x={50} y={80} width={380} height={8} fill={BRAND} />
    <Heading x={76} y={122} w={150} />
    <Line x={76} y={156} w={170} />
    <Line x={76} y={176} w={130} />
    <Button x={290} y={140} w={112} h={44} />
  </Card>
)

/** Its images in the block picker. */
export default { thumbnail, icon: Megaphone } satisfies BlockPicker
