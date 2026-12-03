import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getProjectSkillChoices } from '../services/projectSkills'
import { SKILLS } from '../test/skills'
import type { Project } from '../types'
import ProjectForm from './ProjectForm'

const png = (name: string) => new File(['x'], name, { type: 'image/png' })

function setup(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  const onCancel = vi.fn()
  render(<ProjectForm onSubmit={onSubmit} onCancel={onCancel} />)
  return { onSubmit, onCancel }
}

const save = () => userEvent.click(screen.getByRole('button', { name: 'Guardar proyecto' }))
const photos = () => screen.getAllByRole('img').map((i) => i.getAttribute('alt'))

beforeEach(() => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:${n++}`)
  URL.revokeObjectURL = vi.fn()
})

describe('ProjectForm', () => {
  it('requires a name', async () => {
    const { onSubmit } = setup()
    await save()
    expect(screen.getByText('El nombre es obligatorio')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre *')).toHaveAttribute('aria-invalid', 'true')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('refuses a country that is not on the list, and saves the list spelling', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText('Nombre *'), 'Casa')
    await userEvent.type(screen.getByLabelText('País'), 'Narnia')
    await save()
    expect(screen.getByText('Elige un país de la lista')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
    await userEvent.clear(screen.getByLabelText('País'))
    await userEvent.type(screen.getByLabelText('País'), 'mexico')
    await save()
    expect(onSubmit.mock.calls[0][0].project.country).toBe('México')
  })

  it('offers, to who edits through zones, only their countries', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(<ProjectForm zoneCountries={['México', 'Perú']} onSubmit={onSubmit} onCancel={() => {}} />)
    expect(screen.getByText('Solo países de tus zonas')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nombre *'), 'Casa')
    await userEvent.click(screen.getByLabelText('País'))
    expect(screen.getAllByRole('option', { name: /México|Perú/ })).toHaveLength(2)
    expect(screen.queryByRole('option', { name: 'España' })).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('País'), 'España')
    await save()
    expect(screen.getByText('Elige un país de tus zonas')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('validates the mail format but leaves the phone free', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText('Nombre *'), 'Casa')
    await userEvent.type(screen.getByLabelText('Teléfono'), 'abc 123')
    await userEvent.type(screen.getByLabelText('Mail'), 'no-es-correo')
    await save()
    expect(screen.getByText('Escribe un correo válido')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits trimmed values, empty fields as null and open by default', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText('Nombre *'), '  Casa Norte ')
    await userEvent.type(screen.getByLabelText('País'), ' México ')
    await save()
    expect(onSubmit).toHaveBeenCalledWith({
      project: {
        name: 'Casa Norte',
        responsible: null,
        description: null,
        details: null,
        started_at: null,
        country: 'México',
        region: null,
        phone: null,
        mail: null,
        status: 'open',
      },
      images: [],
    })
  })

  it('sends the details text', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText('Nombre *'), 'Casa')
    await userEvent.type(screen.getByLabelText('Detalles'), 'Uno.{Enter}{Enter}Dos.')
    await save()
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ project: expect.objectContaining({ details: 'Uno.\n\nDos.' }) }),
    )
  })

  it('sends the chosen status and date', async () => {
    const { onSubmit } = setup()
    await userEvent.type(screen.getByLabelText('Nombre *'), 'Casa')
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'paused')
    await userEvent.type(screen.getByLabelText('Inicio'), '2026-03-01')
    await save()
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ project: expect.objectContaining({ status: 'paused', started_at: '2026-03-01' }) }),
    )
  })

  it('adds, reorders and removes photos, and submits them in order', async () => {
    const { onSubmit } = setup()
    const a = png('a.png')
    const b = png('b.png')
    const c = png('c.png')
    await userEvent.type(screen.getByLabelText('Nombre *'), 'Casa')
    await userEvent.upload(document.querySelector('input[type=file]')!, [a, b, c])
    expect(photos()).toEqual(['Foto 1', 'Foto 2', 'Foto 3'])
    expect(screen.getByText('Portada')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Bajar foto 1' })) // b a c
    await userEvent.click(screen.getByRole('button', { name: 'Quitar foto 3' })) // b a
    expect(screen.getByRole('button', { name: 'Subir foto 1' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Bajar foto 2' })).toBeDisabled()
    expect(photos()).toEqual(['Foto 1', 'Foto 2'])
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)

    await save()
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        images: [
          { kind: 'new', file: b },
          { kind: 'new', file: a },
        ],
      }),
    )
  })

  it('rejects non-image files', async () => {
    setup()
    await userEvent.upload(
      document.querySelector('input[type=file]')!,
      new File(['x'], 'doc.pdf', { type: 'application/pdf' }),
      { applyAccept: false },
    )
    expect(screen.getByRole('alert')).toHaveTextContent('doc.pdf: El archivo debe ser una imagen')
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })

  it('shows the error and keeps the form when saving fails', async () => {
    setup(vi.fn().mockRejectedValue(new Error('boom')))
    await userEvent.type(screen.getByLabelText('Nombre *'), 'Casa')
    await save()
    expect(await screen.findByText('boom')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre *')).toHaveValue('Casa')
    expect(screen.getByRole('button', { name: 'Guardar proyecto' })).toBeEnabled()
  })

  it('cancels', async () => {
    const { onCancel } = setup()
    await userEvent.click(within(screen.getByRole('form')).getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalled()
  })

  describe('edit mode', () => {
    const project: Project = {
      id: 'p1',
      name: 'Casa Norte',
      responsible: 'Ana',
      description: 'Corta',
      details: 'Largo',
      started_at: '2026-01-01',
      country: 'México',
      region: 'Yucatán',
      phone: '999',
      mail: 'a@b.com',
      status: 'paused',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      project_images: [
        { id: 'i2', path: 'p1/b.webp', position: 1, alt: null },
        { id: 'i1', path: 'p1/a.webp', position: 0, alt: null },
      ],
    }
    const open = (onSubmit = vi.fn().mockResolvedValue(undefined)) => {
      render(<ProjectForm project={project} onSubmit={onSubmit} onCancel={vi.fn()} />)
      return onSubmit
    }

    describe('creator', () => {
      const creator = { options: [{ id: 'u1', name: 'Ana' }, { id: 'u2', name: 'Leo' }] }
      const withCreator = (created_by: string | null, onSubmit = vi.fn().mockResolvedValue(undefined)) => {
        render(<ProjectForm project={{ ...project, created_by }} creator={creator} onSubmit={onSubmit} onCancel={vi.fn()} />)
        return onSubmit
      }

      it('shows who owns it and sends a change only when there is one', async () => {
        const onSubmit = withCreator('u1')
        expect(screen.getByLabelText('Creador')).toHaveValue('u1')
        await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
        expect(onSubmit.mock.calls[0][0].project).not.toHaveProperty('created_by')
      })

      it('sends the new owner, or null when it is cleared', async () => {
        const onSubmit = withCreator('u1')
        await userEvent.selectOptions(screen.getByLabelText('Creador'), 'u2')
        await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
        expect(onSubmit.mock.calls[0][0].project.created_by).toBe('u2')
      })

      it('clears the owner with "Sin asignar"', async () => {
        const onSubmit = withCreator('u1')
        await userEvent.selectOptions(screen.getByLabelText('Creador'), '')
        await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
        expect(onSubmit.mock.calls[0][0].project.created_by).toBeNull()
      })

      it('is not offered without the option, nor when creating', () => {
        open()
        expect(screen.queryByLabelText('Creador')).not.toBeInTheDocument()
      })

      it('is not offered when creating, even for admins', () => {
        render(<ProjectForm creator={creator} onSubmit={vi.fn()} onCancel={vi.fn()} />)
        expect(screen.queryByLabelText('Creador')).not.toBeInTheDocument()
      })
    })

    it('prefills every field and lists the saved photos in position order', () => {
      open()
      expect(screen.getByRole('form', { name: 'Editar proyecto' })).toBeInTheDocument()
      expect(screen.getByLabelText('Nombre *')).toHaveValue('Casa Norte')
      expect(screen.getByLabelText('Detalles')).toHaveValue('Largo')
      expect(screen.getByLabelText('Estado')).toHaveValue('paused')
      expect(screen.getByLabelText('Inicio')).toHaveValue('2026-01-01')
      const srcs = screen.getAllByRole('img').map((i) => i.getAttribute('src'))
      expect(srcs[0]).toContain('a.webp')
      expect(srcs[1]).toContain('b.webp')
      expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument()
    })

    it('submits saved photos as existing and added ones as new, in the final order', async () => {
      const onSubmit = open()
      const extra = png('c.png')
      await userEvent.upload(document.querySelector('input[type=file]')!, extra)
      await userEvent.click(screen.getByRole('button', { name: 'Quitar foto 1' }))
      await userEvent.click(screen.getByRole('button', { name: 'Subir foto 2' }))
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          images: [
            { kind: 'new', file: extra },
            { kind: 'existing', id: 'i2', path: 'p1/b.webp' },
          ],
        }),
      )
      // Only the object URL of the new file is ever revoked; saved photos use public URLs.
      expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    })
  })
})

describe('ProjectForm: what the project looks for', () => {
  const fill = () => userEvent.type(screen.getByLabelText('Nombre *'), 'Casa')

  it('sends the applications switch and the skills only when changed', async () => {
    vi.mocked(getProjectSkillChoices).mockResolvedValueOnce({ catalog: SKILLS, selected: [] })
    const { onSubmit } = setup()
    await fill()
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Carpintería' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Enseñar' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Recibe postulaciones' }))
    expect(screen.queryByRole('checkbox', { name: 'Plomería' })).not.toBeInTheDocument()
    await save()
    expect(onSubmit.mock.calls[0][0].skills).toEqual(['carpentry', 'teaching'])
    expect(onSubmit.mock.calls[0][0].project.accepts_applications).toBe(true)
  })

  it('leaves both out when untouched, and keeps a switched off skill the project has', async () => {
    vi.mocked(getProjectSkillChoices).mockResolvedValueOnce({ catalog: SKILLS, selected: ['plumbing'] })
    const { onSubmit } = setup()
    await fill()
    expect(await screen.findByRole('checkbox', { name: 'Plomería' })).toBeChecked()
    await save()
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('skills')
    expect(onSubmit.mock.calls[0][0].project).not.toHaveProperty('accepts_applications')
  })
})
