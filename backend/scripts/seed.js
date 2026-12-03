/**
 * seed.js - Database seeder for demo accounts
 * Run: node scripts/seed.js
 * Creates: 1 admin, 2 guides, 4 students with known credentials
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') })
const mongoose = require('mongoose')
const User = require('../models/User')

const seed = async () => {
  await mongoose.connect(process.env.MONGO_URI)
  console.log('✅ DB Connected')

  // Clear existing users
  await User.deleteMany({})

  const users = [
    {
      name: 'Admin User',
      email: 'admin@demo.edu',
      password: 'password123',
      role: 'admin',
      facultyId: 'ADMIN001',
      department: 'Computer Science',
    },
    {
      name: 'Prof. Alok Gupta',
      email: 'alok.teacher@demo.edu',
      password: 'password123',
      role: 'teacher',
      facultyId: 'TCH001',
      department: 'Computer Science',
      className: 'CSE',
      section: 'A',
    },
    {
      name: 'Dr. Neha Sen',
      email: 'neha.teacher@demo.edu',
      password: 'password123',
      role: 'teacher',
      facultyId: 'TCH002',
      department: 'Information Technology',
      className: 'CSE',
      section: 'B',
    },
    {
      name: 'Dr. Priya Sharma',
      email: 'guide@demo.edu',
      password: 'password123',
      role: 'guide',
      facultyId: 'FAC001',
      department: 'Computer Science',
      expertiseDomains: ['Machine Learning', 'Data Science', 'Web Development'],
    },
    {
      name: 'Prof. Rahul Verma',
      email: 'guide2@demo.edu',
      password: 'password123',
      role: 'guide',
      facultyId: 'FAC002',
      department: 'Information Technology',
      expertiseDomains: ['IoT', 'Cloud Computing', 'Cybersecurity'],
    },
    {
      name: 'Ravi Kumar',
      email: 'student@demo.edu',
      password: 'password123',
      role: 'student',
      enrollmentNumber: '0101CS21001',
      department: 'Computer Science',
      className: 'CSE',
      section: 'A',
      year: '3',
    },
    {
      name: 'Anjali Singh',
      email: 'student2@demo.edu',
      password: 'password123',
      role: 'student',
      enrollmentNumber: '0101CS21002',
      department: 'Computer Science',
      className: 'CSE',
      section: 'A',
      year: '3',
    },
    {
      name: 'Mohit Jain',
      email: 'student3@demo.edu',
      password: 'password123',
      role: 'student',
      enrollmentNumber: '0101CS21003',
      department: 'Computer Science',
      className: 'CSE',
      section: 'A',
      year: '3',
    },
    {
      name: 'Sneha Patel',
      email: 'student4@demo.edu',
      password: 'password123',
      role: 'student',
      enrollmentNumber: '0101CS21004',
      department: 'Computer Science',
      className: 'CSE',
      section: 'A',
      year: '3',
    },
  ]

  for (const u of users) {
    await User.create(u);
  }
  console.log(`🌱 Seeded ${users.length} users`)
  console.log('\n📋 Demo Credentials:')
  users.forEach(u => console.log(`  ${u.role.padEnd(7)} | ${u.email.padEnd(22)} | password123`))

  await mongoose.disconnect()
  console.log('\n✅ Seeding complete!')
}

seed().catch(err => { console.error(err); process.exit(1) })
