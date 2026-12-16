import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { toHaveNoViolations } from 'jest-axe'
import { afterEach, expect } from 'vitest'

/**
 * Matcher `toHaveNoViolations` do `jest-axe` (plano do redesign, passo 7.4):
 * fica registrado aqui para que qualquer teste chame
 * `expect(await axe(container)).toHaveNoViolations()` sem importar o matcher.
 */
expect.extend(toHaveNoViolations)

declare module 'vitest' {
  // A fusão de interfaces exige a mesma lista de parâmetros de tipo de
  // `Matchers` no Vitest.
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    T = unknown,
  > {
    toHaveNoViolations(): R
  }
}

/**
 * O jsdom não implementa algumas APIs do navegador que os componentes reais
 * usam. Os apelidos abaixo são mínimos e valem para toda a suíte (plano do
 * redesign, passo 0.5):
 * - `matchMedia`: `TemaToggle`, `Toaster` e `lib/tema.ts` leem o tema do sistema.
 * - `ResizeObserver`, `scrollIntoView` e captura de ponteiro: usados pelo
 *   posicionamento e pelos gestos do Radix (menus, seletores, diálogos).
 */
if (typeof window.matchMedia !== 'function') {
  window.matchMedia = ((consulta: string) => ({
    matches: false,
    media: consulta,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

if (typeof globalThis.ResizeObserver !== 'function') {
  class ResizeObserverFalso {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverFalso as unknown as typeof ResizeObserver
}

if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => {}
}

if (typeof Element.prototype.hasPointerCapture !== 'function') {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
}

afterEach(() => {
  cleanup()
})
