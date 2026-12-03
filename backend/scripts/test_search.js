require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Group = require('../models/Group');

const runSearchTest = async () => {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is missing in env');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('✅ Connected to MongoDB for search testing');

  // Let's find some users
  const students = await User.find({ role: 'student' }).limit(2);
  const guides = await User.find({ role: 'guide' }).limit(1);

  if (students.length === 0) {
    console.log('⚠️ No students found in database. Please run seed script first.');
    await mongoose.disconnect();
    return;
  }

  const leader = students[0];
  const guide = guides[0] || null;

  // Cleanup old test groups to avoid pollution
  await Group.deleteMany({ groupName: /^TestSearchGroup/ });
  console.log('🧹 Cleaned up old search test groups');

  // Create test groups
  const g1 = await Group.create({
    groupName: 'TestSearchGroup Alpha',
    leader: leader._id,
    members: [leader._id],
    projectDetails: {
      title: 'Machine Learning Image Classification Proj',
      description: 'Predict images using deep learning neural networks.',
      domain: 'Machine Learning',
      category: 'Research'
    },
    academicYear: '2026',
    guide: guide ? guide._id : null,
    guideStatus: guide ? 'accepted' : 'not_assigned'
  });

  console.log(`✅ Created test group: "${g1.groupName}" with project title: "${g1.projectDetails.title}" led by "${leader.name}"`);

  // Define helper function mimicking search logic
  const search = async (queryText) => {
    let filter = {};
    if (queryText) {
      const searchRegex = new RegExp(queryText, 'i');
      
      const matchingUsers = await User.find({
        name: { $regex: searchRegex },
        role: 'student'
      }).select('_id');
      
      const userIds = matchingUsers.map(u => u._id);
      
      filter = {
        $or: [
          { groupName: { $regex: searchRegex } },
          { 'projectDetails.title': { $regex: searchRegex } },
          { leader: { $in: userIds } }
        ]
      };
    }

    const groups = await Group.find(filter)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber')
      .populate('guide', 'name email facultyId department');

    return groups.map(g => ({
      groupId: g._id,
      groupName: g.groupName,
      projectTitle: g.projectDetails?.title || '',
      leaderName: g.leader?.name || '',
      membersCount: g.members?.length || 0,
      guideName: g.guide?.name || null,
      projectStatus: g.projectStatus
    }));
  };

  // Test 1: Search by Group Name
  console.log('\n🔍 Testing search by Group Name: "SearchGroup Alpha"');
  const r1 = await search('SearchGroup Alpha');
  if (r1.length > 0 && r1[0].groupName === 'TestSearchGroup Alpha') {
    console.log(`🎉 Success! Found group: "${r1[0].groupName}"`);
  } else {
    throw new Error('Test 1 failed: Group name search did not return expected group');
  }

  // Test 2: Search by Project Title
  console.log('\n🔍 Testing search by Project Title: "Image Classification"');
  const r2 = await search('Image Classification');
  if (r2.length > 0 && r2[0].projectTitle.includes('Image Classification')) {
    console.log(`🎉 Success! Found project: "${r2[0].projectTitle}"`);
  } else {
    throw new Error('Test 2 failed: Project title search did not return expected group');
  }

  // Test 3: Search by Leader Name
  console.log(`\n🔍 Testing search by Leader Name: "${leader.name}"`);
  const r3 = await search(leader.name);
  if (r3.length > 0 && r3.some(g => g.leaderName === leader.name)) {
    console.log(`🎉 Success! Found group led by: "${leader.name}"`);
  } else {
    throw new Error('Test 3 failed: Leader name search did not return expected group');
  }

  // Cleanup after success
  await Group.deleteMany({ groupName: /^TestSearchGroup/ });
  await mongoose.disconnect();
  console.log('\n🏁 All Search Tests Passed Successfully!');
};

runSearchTest().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
