"use client"

import { useEffect, useState } from "react"
import { Share } from "lucide-react"
import { Toast } from "@/components/ui/toast"
import { APP_NAME } from "@/lib/constants"
import { changeAndFocus } from "@/lib/focus"
import { recall, remember } from "@/lib/remember"

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> }

const DISMISSED_KEY = "pwa-install-dismissed"
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) // an iPad says it is a Mac
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true

/** Shows only when installing is actually possible: Chromium's install prompt, or the way through Apple's share sheet. */
export function InstallPrompt() {
  const [mode, setMode] = useState<"ios" | "install" | null>(null)
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    if (isInstalled() || recall(DISMISSED_KEY)) return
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
    remember(DISMISSED_KEY, "true")
    changeAndFocus(() => setMode(null), ".dock > .toast .toast-close")
  }

  const install = async () => {
    await installEvent?.prompt()
    dismiss()
  }

  if (!mode || (mode === "install" && !installEvent)) return null

  return (
    <Toast label={`Install ${APP_NAME}`} onClose={dismiss} action={mode === "install" && <button type="button" onClick={install}>Install</button>}>
      {mode === "ios" ? <>To install, tap <Share className="inline size-6 align-[-0.15em]" aria-label="Share" />, then Add to Home Screen</> : `Install ${APP_NAME}`}
    </Toast>
  )
}
