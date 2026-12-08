// The demo has no sign-in. Instead you pick who you are from the bar at the top.
// In the real app, sign-in is Google, limited to @columbia.edu and @barnard.edu
// (Screen 1 in the Figma file), and the database checks it again.

const id = (n) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`

export const BUILDINGS = { cl: '99 Claremont', jj: 'John Jay', sz: 'Sulzberger' }

export const PERSONAS = [
  { id: id(1), name: 'Julia', building: 'cl', role: 'borrow', blurb: 'Mostly borrows' },
  { id: id(16), name: 'Jordan', building: 'jj', role: 'borrow', blurb: 'Mostly borrows' },
  { id: id(17), name: 'Alex', building: 'sz', role: 'borrow', blurb: 'Mostly borrows' },
  { id: id(2), name: 'Sam', building: 'cl', role: 'both', blurb: 'Lends a projector' },
  { id: id(3), name: 'Dana', building: 'cl', role: 'lend', blurb: 'Lends a projector' },
  { id: id(4), name: 'Leo', building: 'sz', role: 'lend', blurb: 'Lends a projector' },
  { id: id(5), name: 'Omar', building: 'jj', role: 'both', blurb: 'Lends a projector, a PS5, a dolly' },
  { id: id(8), name: 'Jun', building: 'cl', role: 'both', blurb: 'Lends a PS5, a speaker' },
  { id: id(11), name: 'Theo', building: 'cl', role: 'both', blurb: 'Lends a PS5, a Switch, an iPad' },
  { id: id(9), name: 'Zoe', building: 'cl', role: 'lend', blurb: 'Lends a PS5 Pro, a speaker, games' },
  { id: id(7), name: 'Grace', building: 'sz', role: 'lend', blurb: 'Lends a speaker, a ring light' },
  { id: id(6), name: 'Priya', building: 'jj', role: 'lend', blurb: 'Lends a speaker, an iPad' },
  { id: id(10), name: 'Ben', building: 'jj', role: 'lend', blurb: 'Lends a speaker, chairs, a fog machine' },
  { id: id(12), name: 'Ava', building: 'jj', role: 'lend', blurb: 'Lends a Switch, a camera' },
  { id: id(13), name: 'Lila', building: 'sz', role: 'lend', blurb: 'Lends a calculator, string lights' },
  { id: id(14), name: 'Mia', building: 'jj', role: 'lend', blurb: 'Lends a calculator, a camera' },
  { id: id(15), name: 'Noah', building: 'sz', role: 'lend', blurb: 'Lends a dolly, a fog machine' },
]

export const byId = (pid) => PERSONAS.find((p) => p.id === pid)
// Older links used #/maya/..., before the main borrower was renamed Julia.
const ALIASES = { maya: 'julia' }
export const byName = (name) => {
  const n = String(name || '').toLowerCase()
  return PERSONAS.find((p) => p.name.toLowerCase() === (ALIASES[n] || n))
}

// Everyone can borrow and lend. The role only says where a person starts (their main use in the demo).
export const canBorrow = (p) => !!p
export const canLend = (p) => !!p
export const startScreen = (p) => (p && p.role === 'lend' ? 'inbox' : 'home')
