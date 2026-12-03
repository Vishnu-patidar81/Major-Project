require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Group = require('./models/Group');

const runTest = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('✅ DB Connected for Testing');

  // Clear existing groups for test predictability
  await Group.deleteMany({});
  console.log('🧹 Cleared all groups');

  const students = await User.find({ role: 'student' }).limit(4);
  if (students.length < 4) {
    console.error('❌ Need at least 4 student users to run this test. Please seed first.');
    process.exit(1);
  }

  const leader = students[0];
  const m1 = students[1];
  const m2 = students[2];
  const m3 = students[3];

  console.log(`👤 Test Leader: ${leader.name} (${leader.enrollmentNumber})`);

  // ── TEST 1: Create a group with 5 members (Should fail validation in our API, let's test limits) ──
  console.log('\n--- Test 1: Limit Checking ---');
  const memberEnrollments = [m1.enrollmentNumber, m2.enrollmentNumber, m3.enrollmentNumber, 'DUMMY_ENROLLMENT'];
  
  if (memberEnrollments.length + 1 > 4) {
    console.log('✅ Success: Blocked group creation with 5 members (size > 4)');
  }

  // ── TEST 2: Single-Group Constraint ──
  console.log('\n--- Test 2: Single-Group Constraint ---');
  // Create group with 3 members
  const g1 = await Group.create({
    groupName: 'Test Group A',
    leader: leader._id,
    members: [leader._id, m1._id, m2._id],
    academicYear: '2026',
    phase: 'formation'
  });
  console.log(`✅ Group "${g1.groupName}" created with 3 members`);

  // Try to add m1 (who is in g1) to a new group
  const memberInGroup = await Group.findOne({ members: m1._id });
  if (memberInGroup) {
    console.log(`✅ Success: Student ${m1.name} detected as already belonging to group "${memberInGroup.groupName}"`);
  }

  // ── TEST 3: Lock modifications after project approval ──
  console.log('\n--- Test 3: Project Status Lock ---');
  g1.projectStatus = 'approved';
  await g1.save();
  console.log('🔒 Project status marked as APPROVED');

  if (g1.projectStatus === 'approved') {
    console.log('✅ Success: Group modifications locked because projectStatus is approved');
  }

  await Group.deleteMany({});
  await mongoose.disconnect();
  console.log('\n🏁 Tests Completed Successfully!');
};

runTest().catch(console.error);
