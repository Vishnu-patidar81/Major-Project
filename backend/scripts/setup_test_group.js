require('dotenv').config({ path: require('path').join(__dirname, '../.env') })
const mongoose = require('mongoose')
const User = require('../models/User')
const Group = require('../models/Group')

const setupGroup = async () => {
  await mongoose.connect(process.env.MONGO_URI)
  console.log('✅ DB Connected')

  // Find users
  const student = await User.findOne({ email: 'student@demo.edu' })
  const student2 = await User.findOne({ email: 'student2@demo.edu' })
  const guide = await User.findOne({ email: 'guide@demo.edu' })

  if (!student || !student2 || !guide) {
    console.error('❌ Could not find seeded users.')
    await mongoose.disconnect()
    return
  }

  // Clear existing groups
  await Group.deleteMany({})

  // Create group
  const group = await Group.create({
    groupName: 'Beta Devs',
    leader: student._id,
    members: [student._id, student2._id],
    projectDetails: {
      title: 'Smart Learning Platform',
      description: 'An AI-powered academic dashboard for colleges.',
      domain: 'Web Development',
      category: 'Development',
      techStack: ['React', 'Node', 'Express', 'MongoDB'],
      submittedAt: new Date(),
    },
    projectStatus: 'approved',
    guide: guide._id,
    guideStatus: 'accepted',
    className: 'CSE',
    section: 'A',
    year: '3',
    phase: 'active',
  })

  console.log('🌱 Seeded test group for student: Beta Devs')
  console.log(`  Leader: ${student.name}`)
  console.log(`  Guide: ${guide.name}`)
  
  await mongoose.disconnect()
  console.log('✅ setup done!')
}

setupGroup().catch(console.error)
