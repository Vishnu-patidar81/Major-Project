const mongoose = require('mongoose');
const User = require('../models/User');
const Group = require('../models/Group');
const Meeting = require('../models/Meeting');

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const BASE_URL = 'http://localhost:5000/api';

async function fetchApi(url, method, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(BASE_URL + url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'API request failed');
  }
  return data;
}

async function runTests() {
  console.log('--- STARTING BACKEND E2E TESTS ---');
  let student1Token, student2Token, teacherToken, guideToken, adminToken;
  let student1Id, student2Id, teacherId, guideId, adminId;
  let groupId, projectId;

  try {
    console.log('1. Testing Authentication...');
    
    // Login Student 1
    const s1Res = await fetchApi('/auth/login', 'POST', { email: 'student@demo.edu', password: 'password123' });
    student1Token = s1Res.token;
    student1Id = s1Res.user._id;
    console.log('✅ Student 1 Login');

    // Login Student 2
    const s2Res = await fetchApi('/auth/login', 'POST', { email: 'student2@demo.edu', password: 'password123' });
    student2Token = s2Res.token;
    student2Id = s2Res.user._id;
    console.log('✅ Student 2 Login');

    // Login Teacher
    const tRes = await fetchApi('/auth/login', 'POST', { email: 'alok.teacher@demo.edu', password: 'password123' });
    teacherToken = tRes.token;
    teacherId = tRes.user._id;
    console.log('✅ Teacher Login');

    // Login Guide
    const gRes = await fetchApi('/auth/login', 'POST', { email: 'guide@demo.edu', password: 'password123' });
    guideToken = gRes.token;
    guideId = gRes.user._id;
    console.log('✅ Guide Login');

    // Login Admin
    const aRes = await fetchApi('/auth/login', 'POST', { email: 'admin@demo.edu', password: 'password123' });
    adminToken = aRes.token;
    adminId = aRes.user._id;
    console.log('✅ Admin Login');

    console.log('\n2. Testing Group Operations...');
    
    // Delete existing groups for this leader
    await mongoose.connect(process.env.MONGO_URI);
    await Group.deleteMany({ leader: student1Id });
    
    // Create Group
    const createGroupRes = await fetchApi('/groups', 'POST', { groupName: 'Test Group Alpha' }, student1Token);
    groupId = createGroupRes.group._id;
    console.log('✅ Create Group');

    // Add member
    try {
        await fetchApi(`/groups/add-member`, 'POST', { enrollmentNumber: '0101CS21002' }, student1Token);
        console.log('✅ Add Member');
    } catch(err) {
        console.error('❌ Add Member failed:', err.message);
    }

    console.log('\n3. Testing Project Operations...');
    try {
        const projRes = await fetchApi('/projects/submit', 'POST', {
            groupId: groupId,
            title: 'AI Chatbot',
            description: 'A smart chatbot',
            domain: 'Machine Learning',
            category: 'Development',
            techStack: ['Python', 'React']
        }, student1Token);
        console.log('✅ Submit Project');
    } catch(err) {
        console.error('❌ Submit Project failed:', err.message);
    }

    if (groupId) {
        try {
            await fetchApi(`/projects/${groupId}/approve`, 'PUT', {
                status: 'approved',
                remarks: 'Looks good'
            }, teacherToken);
            console.log('✅ Approve Project');
        } catch(err) {
            console.error('❌ Approve Project failed:', err.message);
        }
    }

    console.log('\n4. Testing Guide Assignment...');
    try {
        await fetchApi(`/guides/assign`, 'PUT', {
            groupId: groupId,
            guideId: guideId
        }, teacherToken);
        console.log('✅ Assign Guide');
    } catch(err) {
        console.error('❌ Assign Guide failed:', err.message);
    }

    try {
        await fetchApi(`/guides/accept/${groupId}`, 'PUT', {}, guideToken);
        console.log('✅ Guide Accepts Assignment');
    } catch(err) {
        console.error('❌ Guide Accept failed:', err.message);
    }

    console.log('\n5. Testing Meeting Creation...');
    try {
        await fetchApi('/meetings/schedule', 'POST', {
            groupId: groupId,
            scheduledDate: new Date(Date.now() + 86400000).toISOString(),
            scheduledTime: '10:00 AM',
            mode: 'Offline',
            venue: 'Main Campus',
            building: 'Block A',
            roomNumber: '101',
            agenda: 'Discuss project'
        }, guideToken);
        console.log('✅ Create Meeting');
    } catch(err) {
        console.error('❌ Create Meeting failed:', err.message);
    }

    console.log('\n6. Testing Evaluations...');
    try {
        await fetchApi('/evaluations', 'POST', {
            groupId: groupId,
            milestone: 'Mid-term Review',
            milestoneType: 'Custom',
            maxMarks: 100,
            studentMarks: [
                { student: student1Id, marks: 85, remarks: 'Good progress' },
                { student: student2Id, marks: 88, remarks: 'Excellent work' }
            ]
        }, teacherToken);
        console.log('✅ Create Evaluation');
    } catch(err) {
        console.error('❌ Create Evaluation failed:', err.message);
    }

    console.log('\n--- TESTS COMPLETED ---');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ ERROR during execution:');
    console.error(error.message);
    process.exit(1);
  }
}

runTests();
