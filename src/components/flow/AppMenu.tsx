import { Menu, Moon, RotateCcw, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { InstallButton } from "@/components/InstallButton"
import { useTheme } from "@/components/ThemeProvider"
import { useBillStore } from "@/store/useBillStore"

/** Things that aren't part of splitting: new bill, theme, install. */
export function AppMenu() {
  const { theme, toggle } = useTheme()
  const clearAll = useBillStore((s) => s.clearAll)

  const onNewBill = () => {
    if (window.confirm("Clear all people and items? This cannot be undone.")) {
      clearAll()
    }
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" className="h-11 w-11 p-0" aria-label="Menu">
          <Menu className="!size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex flex-col gap-2">
        <SheetHeader>
          <SheetTitle>Bill Splitter Pro</SheetTitle>
          <SheetDescription className="sr-only">App menu</SheetDescription>
        </SheetHeader>
        <Button type="button" variant="ghost" className="h-11 justify-start" onClick={onNewBill}>
          <RotateCcw />
          New bill
        </Button>
        <Button type="button" variant="ghost" className="h-11 justify-start" onClick={toggle}>
          {theme === "dark" ? <Sun /> : <Moon />}
          {theme === "dark" ? "Light mode" : "Dark mode"}
        </Button>
        <InstallButton />
      </SheetContent>
    </Sheet>
  )
}
