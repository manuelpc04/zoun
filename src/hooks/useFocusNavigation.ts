import { useEffect, useRef, type RefObject } from 'react'
import type { GamepadAction, GamepadAnalogEvent } from '../lib/gamepad'

interface FocusNavigationOptions {
  enabled: boolean
  onEscape: () => void
}

interface RememberedFocus {
  focusKey: string | null
  ariaLabel: string | null
  index: number
}

/** Paso de ajuste base para un slider con analog stick (en unidades de rango). */
const ANALOG_STEP_BASE = 2

function captureFocusMemory(el: HTMLElement, focusable: HTMLElement[]): RememberedFocus {
  return {
    focusKey: el.dataset.focusKey ?? null,
    ariaLabel: el.getAttribute('aria-label'),
    index: Math.max(0, focusable.indexOf(el)),
  }
}

function resolveInitialTarget(
  focusable: HTMLElement[],
  remembered: RememberedFocus | null,
): HTMLElement | undefined {
  if (focusable.length === 0) return undefined

  if (remembered) {
    if (remembered.focusKey) {
      const byKey = focusable.find((el) => el.dataset.focusKey === remembered.focusKey)
      if (byKey) return byKey
    }
    if (remembered.ariaLabel) {
      const byLabel = focusable.find((el) => el.getAttribute('aria-label') === remembered.ariaLabel)
      if (byLabel) return byLabel
    }
    const clamped = Math.min(remembered.index, focusable.length - 1)
    if (focusable[clamped]) return focusable[clamped]
  }

  return focusable.find((el) => el.dataset.defaultFocus === 'true') ?? focusable[0]
}

export function useFocusNavigation(
  containerRef: RefObject<HTMLElement | null>,
  { enabled, onEscape }: FocusNavigationOptions,
) {
  const rememberedFocusRef = useRef<RememberedFocus | null>(null)

  useEffect(() => {
    if (!enabled) return
    const root = containerRef.current
    if (!root) return
    const navigationRoot: HTMLElement = root

    function getFocusableElements(): HTMLElement[] {
      return Array.from(
        navigationRoot.querySelectorAll<HTMLElement>('[data-focusable="true"]'),
      ).filter((el) => !el.hasAttribute('disabled'))
    }

    function rememberElement(el: HTMLElement | null) {
      if (!el || el.dataset.focusable !== 'true') return
      const focusable = getFocusableElements()
      if (focusable.includes(el)) {
        rememberedFocusRef.current = captureFocusMemory(el, focusable)
      }
    }

    function focusInitialTarget(): HTMLElement | undefined {
      const focusable = getFocusableElements()
      const target = resolveInitialTarget(focusable, rememberedFocusRef.current)
      if (target) {
        target.focus()
        rememberedFocusRef.current = captureFocusMemory(target, focusable)
      }
      return target
    }

    if (!navigationRoot.contains(document.activeElement)) {
      focusInitialTarget()
    } else if (document.activeElement instanceof HTMLElement) {
      rememberElement(document.activeElement)
    }

    function setGamepadNav(active: boolean) {
      if (active) {
        navigationRoot.dataset.gamepadNav = 'true'
      } else {
        delete navigationRoot.dataset.gamepadNav
      }
    }

    function onPointerDown() {
      setGamepadNav(false)
    }

    function onFocusIn(event: FocusEvent) {
      if (event.target instanceof HTMLElement) {
        rememberElement(event.target)
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      setGamepadNav(true)
      if (event.key === 'Escape') {
        event.preventDefault()
        onEscape()
        return
      }

      if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
      const focusable = getFocusableElements()
      if (focusable.length === 0) return
      const currentIndex = focusable.indexOf(document.activeElement as HTMLElement)
      event.preventDefault()
      if (currentIndex < 0) {
        focusInitialTarget()
        return
      }
      const direction = event.key === 'ArrowDown' ? 1 : -1
      const nextIndex = (currentIndex + direction + focusable.length) % focusable.length
      const nextEl = focusable[nextIndex]
      nextEl?.focus()
      rememberElement(nextEl ?? null)
    }

    function onGamepad(event: Event) {
      const detail = (event as CustomEvent<GamepadAction | GamepadAnalogEvent>).detail
      if (!detail) return
      setGamepadNav(true)

      // Evento analógico: ajusta el slider enfocado de forma proporcional.
      if (typeof detail === 'object' && detail.type === 'analog-x') {
        const activeElement = document.activeElement
        if (
          activeElement instanceof HTMLInputElement &&
          activeElement.type === 'range' &&
          navigationRoot.contains(activeElement)
        ) {
          const min = parseFloat(activeElement.min || '0')
          const max = parseFloat(activeElement.max || '100')
          const range = max - min
          const step = ANALOG_STEP_BASE * Math.abs(detail.value) * (range / 100)
          const delta = detail.value > 0 ? step : -step
          const current = parseFloat(activeElement.value)
          const next = Math.min(max, Math.max(min, current + delta))
          activeElement.value = String(next)
          activeElement.dispatchEvent(new Event('input', { bubbles: true }))
          activeElement.dispatchEvent(new Event('change', { bubbles: true }))
        }
        return
      }

      const action = detail as GamepadAction

      if (action === 'back') {
        onEscape()
        return
      }

      const focusable = getFocusableElements()
      if (focusable.length === 0) return

      let activeElement = document.activeElement
      if (!(activeElement instanceof HTMLElement) || !navigationRoot.contains(activeElement)) {
        const restored = focusInitialTarget()
        activeElement = restored ?? null
        if (action === 'up' || action === 'down') return
      }
      if (!(activeElement instanceof HTMLElement)) return

      if (action === 'select' && activeElement instanceof HTMLButtonElement) {
        activeElement.click()
        return
      }

      if (action === 'left' || action === 'right') {
        if (!(activeElement instanceof HTMLInputElement) || activeElement.type !== 'range') return
        if (action === 'left') activeElement.stepDown()
        else activeElement.stepUp()
        activeElement.dispatchEvent(new Event('input', { bubbles: true }))
        activeElement.dispatchEvent(new Event('change', { bubbles: true }))
        return
      }

      if (action !== 'up' && action !== 'down') return
      const currentIndex = focusable.indexOf(activeElement)
      if (currentIndex < 0) return
      const direction = action === 'down' ? 1 : -1
      const nextIndex = (currentIndex + direction + focusable.length) % focusable.length
      const nextEl = focusable[nextIndex]
      nextEl?.focus()
      rememberElement(nextEl ?? null)
    }

    navigationRoot.addEventListener('pointerdown', onPointerDown)
    navigationRoot.addEventListener('focusin', onFocusIn)
    navigationRoot.addEventListener('keydown', onKeyDown)
    window.addEventListener('quickbar:gamepad', onGamepad)
    return () => {
      if (
        document.activeElement instanceof HTMLElement &&
        navigationRoot.contains(document.activeElement)
      ) {
        rememberElement(document.activeElement)
      }
      navigationRoot.removeEventListener('pointerdown', onPointerDown)
      navigationRoot.removeEventListener('focusin', onFocusIn)
      navigationRoot.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('quickbar:gamepad', onGamepad)
    }
  }, [containerRef, enabled, onEscape])
}
