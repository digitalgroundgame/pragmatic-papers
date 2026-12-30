import { type ButtonProps, buttonVariants } from "@/components/ui/button"
import { cn } from "@/utilities/utils"
import { PrefetchLink } from "@/components/Link/PrefetchLink"

interface LinkButtonProps extends React.ComponentProps<"a"> {
  variant?: ButtonProps["variant"]
  size?: ButtonProps["size"]
}

const LinkButton: React.FC<LinkButtonProps> = ({
  children,
  variant,
  className,
  size,
  ...props
}) => {
  return (
    <PrefetchLink
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {children}
    </PrefetchLink>
  )
}

export { LinkButton }
