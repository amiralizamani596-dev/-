import bcrypt from 'bcryptjs'

const password = process.argv[2]
const rounds = Number(process.argv[3] || 10)

if (!password) {
  console.error('Usage: npm --prefix server run hash -- "<password>" [rounds]')
  process.exit(1)
}

if (!Number.isInteger(rounds) || rounds < 4 || rounds > 31) {
  console.error('Rounds must be an integer between 4 and 31.')
  process.exit(1)
}

console.log(bcrypt.hashSync(password, rounds))
