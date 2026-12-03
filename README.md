# ProjX — Minor Project Management System

A full-stack MERN application for managing minor projects with role-based access for **Students**, **Guides**, and **Admins**.

---

## 🗂 Project Structure

```
projx-root/
├── backend/          # Express + MongoDB API
└── frontend/         # React + Vite + Tailwind UI
```

---

## ⚙️ Prerequisites

- Node.js v18+
- MongoDB (local or Atlas)
- npm v9+

---

## 🚀 Quick Start

### 1. Start MongoDB
Make sure MongoDB is running locally on port 27017, or update `MONGO_URI` in `backend/.env`.

### 2. Backend Setup
```bash
cd backend
cp .env.example .env      # Configure MongoDB URI, JWT_SECRET, SMTP & ImageKit keys
npm install
node scripts/seed.js      # Seeds demo users (run once)
npm run dev               # Starts server on http://localhost:5000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev               # Starts on http://localhost:5173
```

---

## 🔑 Demo Credentials

| Role    | Email              | Password    |
|---------|--------------------|-------------|
| Teaacher| rati@gmail.com     | 123         |
| Guide   | shreyas@gmail.com  | 123         |
| Student | 0818CS22110         | 123        |


---

## 📡 API Endpoints

### Auth  `/api/auth`
| Method | Endpoint          | Access  | Description            |
|--------|-------------------|---------|------------------------|
| POST   | /register         | Public  | Register new user      |
| POST   | /login            | Public  | Login & get JWT        |
| GET    | /me               | Private | Get current user       |
| POST   | /forgot-password  | Public  | Send OTP to email      |
| POST   | /reset-password   | Public  | Verify OTP & reset     |
| PUT    | /profile          | Private | Update profile         |

### Groups  `/api/groups`
| Method | Endpoint              | Access         |
|--------|-----------------------|----------------|
| POST   | /                     | Student        |
| GET    | /my-group             | Student        |
| POST   | /add-member           | Student(Leader)|
| DELETE | /remove-member/:id    | Student(Leader)|
| GET    | /guide-groups         | Guide          |
| GET    | /all                  | Admin          |
| GET    | /:id                  | Any            |

### Projects  `/api/projects`
| Method | Endpoint           | Access  |
|--------|--------------------|---------|
| POST   | /submit            | Student |
| GET    | /pending           | Admin   |
| GET    | /all               | Admin   |
| PUT    | /:id/approve       | Admin   |
| PUT    | /:id/reject        | Admin   |

### Guides  `/api/guides`
| Method | Endpoint                | Access  |
|--------|-------------------------|---------|
| GET    | /available              | Admin   |
| PUT    | /assign                 | Admin   |
| POST   | /auto-assign/:groupId   | Admin   |
| GET    | /pending-consents       | Guide   |
| PUT    | /accept/:groupId        | Guide   |
| PUT    | /reject/:groupId        | Guide   |

### Meetings  `/api/meetings`
| Method | Endpoint              | Access  |
|--------|-----------------------|---------|
| POST   | /schedule             | Student |
| GET    | /my-meetings          | Student |
| GET    | /guide-meetings       | Guide   |
| PUT    | /:id/report           | Guide   |
| GET    | /:id/pdf              | Any     |
| PUT    | /:id/cancel           | Any     |
| GET    | /all                  | Admin   |

### Evaluations  `/api/evaluations`
| Method | Endpoint            | Access  |
|--------|---------------------|---------|
| POST   | /                   | Admin   |
| GET    | /my-marks           | Student |
| GET    | /group/:id          | Any     |
| GET    | /all                | Admin   |
| PUT    | /:id/finalize       | Admin   |
| GET    | /export/csv         | Admin   |
| GET    | /export/pdf         | Admin   |

### Notifications  `/api/notifications`
| Method | Endpoint            | Access  |
|--------|---------------------|---------|
| GET    | /                   | Private |
| PUT    | /mark-all-read      | Private |
| PUT    | /:id/read           | Private |
| DELETE | /:id                | Private |

---

## 🌊 Complete User Flows

### Student Flow
1. Register → Login
2. Create group (add members by enrollment number)
3. Submit project (title, domain, description) — Leader only
4. Wait for Admin approval
5. Wait for Guide assignment + consent
6. Schedule meetings with guide
7. Download meeting PDF reports
8. View milestone marks

### Admin Flow
1. Login → Dashboard overview
2. Review pending project submissions → Approve / Reject with remarks
3. Assign guides manually or use auto-allocation (domain matching + workload)
4. Enter milestone marks for groups
5. Export grades as CSV or PDF

### Guide Flow
1. Login → View pending consent requests
2. Accept / Reject group assignments
3. View scheduled meetings
4. Fill post-meeting reports (auto OTP-signed)
5. Download PDF meeting logs

---

## 🏗 Tech Stack

**Backend:** Node.js · Express.js · Mongoose · JWT · bcryptjs · PDFKit · Nodemailer  
**Frontend:** React 18 · Vite · Tailwind CSS · React Router v6 · Axios · react-hot-toast  
**Database:** MongoDB  

---

## 📁 Environment Variables (`backend/.env`)

```env
MONGO_URI=mongodb://localhost:27017/projx
JWT_SECRET=your_secret_key
JWT_EXPIRES_IN=7d
PORT=5000
NODE_ENV=development
EMAIL_USER=           # Optional - for real OTP emails
EMAIL_PASS=           # Optional
```

## Login Page

![Login Page](./ScreenShots/loginPage.png)

## Register Page

![Register Page](./ScreenShots/registerPage.png)

## Teacher Dashboard

![Teacher Dashboard](./ScreenShots/TeacherDashboard.png)

## Meeting Form

![Meeting Form](./ScreenShots/MeetingSchedule.png)

### Group Chat

![Chat DashBoard](./ScreenShots/GroupChat.png)


### Guide Dashboard

![Guide Dashboard](./ScreenShots/GuideDashBoard.png)



