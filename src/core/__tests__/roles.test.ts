import { initialsFor, personaForRole, roleLabel } from '@/core/roles';

describe('personaForRole', () => {
  it.each([
    ['owner', 'owner'],
    ['admin', 'admin'],
    ['finance', 'finance'],
    ['supervisor', 'supervisor'],
    ['qa', 'supervisor'],
    ['agent', 'agent'],
  ])('maps %s to %s', (role, persona) => {
    expect(personaForRole(role)).toBe(persona);
  });

  it.each([null, undefined, '', 'superuser'])('fails closed for %p (IA-02)', (role) => {
    expect(personaForRole(role)).toBe('unrecognised');
  });
});

describe('roleLabel and initialsFor', () => {
  it('labels known, unknown and missing roles', () => {
    expect(roleLabel('qa')).toBe('Quality analyst');
    expect(roleLabel('custom')).toBe('custom');
    expect(roleLabel(null)).toBe('Member');
  });

  it('builds initials from up to two words', () => {
    expect(initialsFor('Adaeze Okafor Bello')).toBe('AO');
    expect(initialsFor('  ibrahim ')).toBe('I');
    expect(initialsFor('')).toBe('K');
  });
});
