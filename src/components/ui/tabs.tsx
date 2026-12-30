"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"

import { cn } from "@/utilities/utils"

function Tabs({ className, ...props }: TabsPrimitive.Root.Props): React.ReactNode {
  return <TabsPrimitive.Root data-slot="tabs" className={className} {...props} />
}

/** A row of tabs on a rule, the active one underlined in the brand color. */
function TabsList({ className, ...props }: TabsPrimitive.List.Props): React.ReactNode {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("flex items-end gap-6 border-b", className)}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props): React.ReactNode {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 data-active:border-brand data-active:text-foreground -mb-px rounded-t-sm border-b-2 border-transparent pb-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props): React.ReactNode {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn(
        "focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3",
        className,
      )}
      {...props}
    />
  )
}

export { Tabs, TabsContent, TabsList, TabsTrigger }
