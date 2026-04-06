# 🏢 Worksync Attendance Portal

A modern, fast, and reliable barcode-based employee attendance tracking system. Built with a decoupled 3-tier architecture, this portal allows employees to seamlessly clock in and out while providing administrators with real-time analytics and attendance reporting.

## 🚀 Tech Stack

**Frontend (Client)**
* React.js
* TypeScript
* Vite
* Tailwind CSS

**Backend (Server)**
* Node.js
* Express.js
* Firebase Admin SDK

**Database**
* Google Firebase (Firestore)

---

## ✨ Features

* **Instant Barcode Scanning:** Employees can scan physical ID cards or digital barcodes to clock in/out.
* **Real-Time Dashboard:** Administrators can view live daily attendance and total workforce numbers.
* **Automated Analytics:** The system automatically calculates average attendance rates, total work hours, and overtime.
* **Historical Logs:** View paginated logs of all system activity.
* **Data Export:** Generate and download monthly CSV reports for payroll and HR.

---

## 📂 Project Structure

```text
worksync-attendance-portal/
├── backend/                  # Node.js Express Server
│   ├── node_modules/
│   ├── .env                  # Backend environment variables
│   ├── package.json          
│   ├── server.mjs            # Main backend execution file
│   └── serviceAccountKey.json # Firebase Admin credentials (DO NOT COMMIT)
├── src/                      # React Frontend
│   ├── assets/
│   ├── components/
│   ├── services/
│   │   └── attendanceApi.ts  # Handles API calls to backend
│   ├── App.tsx
│   ├── barcode.tsx
│   └── firebase.ts
├── .env.local                # Frontend environment variables
├── package.json
└── vite.config.ts
How to run
Backend - server node.mjs
Frontend - npm run dev