import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ZounLogo } from './ZounLogo'

describe('ZounLogo', () => {
  it('renders decorative SVG mark with default size and expected geometry', () => {
    const { container } = render(<ZounLogo />)
    const svg = container.querySelector('svg')

    expect(svg).toBeInTheDocument()
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('width', '20')
    expect(svg).toHaveAttribute('height', '20')
    // Squircle frame + 3 sound pulse bars + dock pill
    expect(container.querySelectorAll('rect')).toHaveLength(5)
  })

  it('applies custom size and className', () => {
    const { container } = render(<ZounLogo size={24} className="shrink-0" />)
    const svg = container.querySelector('svg')

    expect(svg).toHaveAttribute('width', '24')
    expect(svg).toHaveAttribute('height', '24')
    expect(svg).toHaveClass('shrink-0')
  })
})
