/** @jsxImportSource @/blocks/blockImages/svg */
import { Share2 } from "lucide"

import {
  Avatar,
  type BlockPicker,
  BRAND,
  Card,
  Glyph,
  INK,
  Line,
  Picture,
} from "@/blocks/blockImages/shapes"

const SocialPost = () => (
  <Card x={100} y={28} w={280} h={264}>
    <Avatar cx={140} cy={68} r={20} />
    <Line x={170} y={54} w={96} fill={INK} />
    <Line x={170} y={74} w={64} />
    <Glyph icon={Share2} x={334} y={52} size={30} color={BRAND} strokeWidth={2.25} />
    <Line x={120} y={106} w={240} />
    <Line x={120} y={128} w={200} />
    <Picture id="post" x={120} y={152} w={240} h={92} />
    <Line x={120} y={260} w={40} />
    <Line x={176} y={260} w={40} />
    <Line x={232} y={260} w={40} />
  </Card>
)

/** Its images in the block picker. */
export default { thumbnail: <SocialPost />, icon: Share2 } satisfies BlockPicker
