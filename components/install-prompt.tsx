"use client"

import { useEffect, useState } from "react"
import { Share } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Toast } from "@/components/ui/toast"
import { APP_NAME } from "@/lib/constants"

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> }

const DISMISSED_KEY = "pwa-install-dismissed"
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !("MSStream" in window)
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches

/** Install banner. Shows only when installing is actually possible: Chromium's install prompt, or iOS share-sheet instructions. */
export function InstallPrompt() {
  const [mode, setMode] = useState<"ios" | "install" | null>(null)
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    if (isStandalone() || localStorage.getItem(DISMISSED_KEY)) return
    const onInstallable = (e: Event) => {
      e.preventDefault()
      setInstallEvent(e as BeforeInstallPromptEvent)
    }
    window.addEventListener("beforeinstallprompt", onInstallable)
    const timer = setTimeout(() => setMode(isIOS() ? "ios" : "install"), 3000)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("beforeinstallprompt", onInstallable)
    }
  }, [])

  const dismiss = () => {
    setMode(null)
    localStorage.setItem(DISMISSED_KEY, "true")
  }

  const install = async () => {
    await installEvent?.prompt()
    dismiss()
  }

  if (!mode || (mode === "install" && !installEvent)) return null

  return (
    <Toast label={`Install ${APP_NAME}`} onClose={dismiss} action={mode === "install" && <Button onClick={install}>Install</Button>}>
      {mode === "ios" ? <>To keep it on your phone, tap <Share className="inline size-5 align-[-0.2em]" aria-label="Share" /> and then <b>Add to Home Screen</b></> : <>Keep {APP_NAME} as an app on this device</>}
    </Toast>
  )
}
