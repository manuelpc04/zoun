import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Music2 } from 'lucide-react'
import { WidgetCard } from './WidgetCard'

describe('WidgetCard', () => {
  it('usa la superficie Glass del Dock con tokens temáticos', () => {
    render(
      <WidgetCard title="Prueba" icon={Music2}>
        Contenido
      </WidgetCard>,
    )

    const card = screen.getByRole('heading', { name: 'Prueba' }).closest('section')
    expect(card).not.toBeNull()
    expect(card).toHaveClass('zoun-card', 'rounded-2xl')
  })
})
