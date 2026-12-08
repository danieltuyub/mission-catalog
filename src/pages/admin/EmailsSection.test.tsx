import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../services/emails', () => ({ sendTestEmail: vi.fn() }))

import { sendTestEmail } from '../../services/emails'
import EmailsSection from './EmailsSection'

describe('EmailsSection', () => {
  it('sends a test and says where it went, or what the server answered', async () => {
    vi.mocked(sendTestEmail).mockResolvedValueOnce({ status: 'sent', to: 'a@b.com' })
    render(<EmailsSection />)
    await userEvent.click(screen.getByRole('button', { name: 'Enviar correo de prueba' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Enviado a a@b.com')

    vi.mocked(sendTestEmail).mockResolvedValueOnce({ status: 'failed', error: 'Invalid login' })
    await userEvent.click(screen.getByRole('button', { name: 'Enviar correo de prueba' }))
    expect(await screen.findByText('Invalid login')).toBeInTheDocument()
  })
})
