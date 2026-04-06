console.log("Attempting to start the server...");
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
dotenv.config();
const app = express();
const port = process.env.PORT || 5000;
// Middleware
app.use(cors());
app.use(express.json());
// Initialize Firebase Admin
import fs from 'fs';
const serviceAccount = JSON.parse(fs.readFileSync('./serviceAccountKey.json', 'utf8'));
initializeApp({
    credential: cert(serviceAccount),
    projectId: process.env.FIREBASE_PROJECT_ID,
});
const db = getFirestore();
// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});
const attendanceService = {
    /**
     * Get attendance statistics for a given month
     * - Total Employees
     * - Average Attendance Rate
     * - Total Work Hours
     * - Overtime Hours
     */
    async getMonthlyStats(year, month) {
        const monthStr = `${year}-${String(month).padStart(2, '0')}`;
        // Fetch all users
        const usersSnapshot = await db.collection('users').get();
        const totalEmployees = usersSnapshot.size;
        // Fetch attendance records for the month
        const attendanceSnapshot = await db
            .collection('attendance')
            .where('month', '==', monthStr)
            .get();
        const attendanceData = [];
        attendanceSnapshot.forEach((doc) => {
            attendanceData.push({
                id: doc.id,
                ...doc.data(),
                timestamp: doc.data().timestamp?.toDate() || new Date(),
            });
        });
        // Calculate attendance rate (unique users with IN records)
        const presentUsers = new Set(attendanceData.filter((a) => a.type === 'IN').map((a) => a.userId)).size;
        const avgAttendanceRate = totalEmployees > 0 ? Math.round((presentUsers / totalEmployees) * 100) : 0;
        // Calculate work hours
        let totalHours = 0;
        let overtimeHours = 0;
        const userSessions = {};
        attendanceData.forEach((record) => {
            if (!userSessions[record.userId])
                userSessions[record.userId] = [];
            userSessions[record.userId].push(record);
        });
        Object.values(userSessions).forEach((records) => {
            records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
            const dailyHours = {};
            records.forEach((record) => {
                if (!dailyHours[record.date])
                    dailyHours[record.date] = {};
                if (record.type === 'IN')
                    dailyHours[record.date].in = record.timestamp;
                if (record.type === 'OUT')
                    dailyHours[record.date].out = record.timestamp;
            });
            Object.values(dailyHours).forEach((day) => {
                if (day.in && day.out) {
                    const hours = (day.out.getTime() - day.in.getTime()) / (1000 * 60 * 60);
                    totalHours += hours;
                    if (hours > 8)
                        overtimeHours += hours - 8;
                }
            });
        });
        return {
            totalEmployees,
            avgAttendanceRate,
            totalWorkHours: Math.round(totalHours),
            overtimeHours: Math.round(overtimeHours),
        };
    },
    /**
     * Get weekly trend for the month
     */
    async getWeeklyTrend(year, month) {
        const monthStr = `${year}-${String(month).padStart(2, '0')}`;
        const attendanceSnapshot = await db
            .collection('attendance')
            .where('month', '==', monthStr)
            .get();
        const weeks = this.getWeeksInMonth(year, month);
        const weeklyCounts = [];
        weeks.forEach((week) => {
            let count = 0;
            attendanceSnapshot.forEach((doc) => {
                const record = doc.data();
                if (record.date >= week.start &&
                    record.date <= week.end &&
                    record.type === 'IN') {
                    count++;
                }
            });
            weeklyCounts.push(count);
        });
        return { trend: weeklyCounts };
    },
    /**
     * Get status distribution
     */
    async getStatusDistribution(year, month) {
        const monthStr = `${year}-${String(month).padStart(2, '0')}`;
        const usersSnapshot = await db.collection('users').get();
        const totalEmployees = usersSnapshot.size;
        const attendanceSnapshot = await db
            .collection('attendance')
            .where('month', '==', monthStr)
            .get();
        const presentUsers = new Set();
        attendanceSnapshot.forEach((doc) => {
            const record = doc.data();
            if (record.type === 'IN') {
                presentUsers.add(record.userId);
            }
        });
        return {
            present: presentUsers.size,
            absent: totalEmployees - presentUsers.size,
            onLeave: 0, // Would need additional logic to track leave
        };
    },
    /**
     * Get attendance log with pagination
     */
    async getAttendanceLog(year, month, page = 1, limit = 10) {
        const monthStr = `${year}-${String(month).padStart(2, '0')}`;
        const skip = (page - 1) * limit;
        // Fetch attendance records
        const attendanceSnapshot = await db
            .collection('attendance')
            .where('month', '==', monthStr)
            .orderBy('timestamp', 'desc')
            .get();
        const total = attendanceSnapshot.size;
        // Get paginated results
        const records = attendanceSnapshot.docs.slice(skip, skip + limit).map(async (doc) => {
            const data = doc.data();
            const userDoc = await db.collection('users').doc(data.userId).get();
            const userData = userDoc.data();
            return {
                id: doc.id,
                userId: data.userId,
                userName: userData?.name || 'Unknown',
                date: data.date,
                timestamp: data.timestamp?.toDate().toISOString(),
                type: data.type,
                timeStr: data.timestamp?.toDate().toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                }),
            };
        });
        return {
            records: await Promise.all(records),
            total,
            page,
            limit,
        };
    },
    /**
     * Helper function to get weeks in a month
     */
    getWeeksInMonth(year, month) {
        const weeks = [];
        const firstDay = new Date(year, month - 1, 1);
        const lastDay = new Date(year, month, 0);
        let currentWeekStart = new Date(firstDay);
        const dayOfWeek = currentWeekStart.getDay();
        const diff = currentWeekStart.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        currentWeekStart.setDate(diff);
        while (currentWeekStart <= lastDay) {
            const weekEnd = new Date(currentWeekStart);
            weekEnd.setDate(currentWeekStart.getDate() + 6);
            weeks.push({
                start: currentWeekStart.toISOString().split('T')[0],
                end: weekEnd.toISOString().split('T')[0],
            });
            currentWeekStart.setDate(currentWeekStart.getDate() + 7);
        }
        return weeks;
    },
};
// ============================================================================
// FILE: backend/routes/attendance.routes.ts
// ============================================================================
app.get('/api/attendance/stats', async (req, res) => {
    try {
        const year = parseInt(req.query.year) || new Date().getFullYear();
        const month = parseInt(req.query.month) || new Date().getMonth() + 1;
        const stats = await attendanceService.getMonthlyStats(year, month);
        res.json(stats);
    }
    catch (error) {
        console.error('Error fetching stats:', error);
        res.status(500).json({ error: 'Failed to fetch statistics' });
    }
});
app.get('/api/attendance/rate', async (req, res) => {
    try {
        const year = parseInt(req.query.year) || new Date().getFullYear();
        const month = parseInt(req.query.month) || new Date().getMonth() + 1;
        const stats = await attendanceService.getMonthlyStats(year, month);
        res.json({ rate: stats.avgAttendanceRate });
    }
    catch (error) {
        console.error('Error fetching attendance rate:', error);
        res.status(500).json({ error: 'Failed to fetch attendance rate' });
    }
});
app.get('/api/attendance/hours', async (req, res) => {
    try {
        const year = parseInt(req.query.year) || new Date().getFullYear();
        const month = parseInt(req.query.month) || new Date().getMonth() + 1;
        const stats = await attendanceService.getMonthlyStats(year, month);
        res.json({
            total: stats.totalWorkHours,
            overtime: stats.overtimeHours,
        });
    }
    catch (error) {
        console.error('Error fetching work hours:', error);
        res.status(500).json({ error: 'Failed to fetch work hours' });
    }
});
app.get('/api/attendance/weekly-trend', async (req, res) => {
    try {
        const year = parseInt(req.query.year) || new Date().getFullYear();
        const month = parseInt(req.query.month) || new Date().getMonth() + 1;
        const trend = await attendanceService.getWeeklyTrend(year, month);
        res.json(trend);
    }
    catch (error) {
        console.error('Error fetching weekly trend:', error);
        res.status(500).json({ error: 'Failed to fetch weekly trend' });
    }
});
app.get('/api/attendance/distribution', async (req, res) => {
    try {
        const year = parseInt(req.query.year) || new Date().getFullYear();
        const month = parseInt(req.query.month) || new Date().getMonth() + 1;
        const distribution = await attendanceService.getStatusDistribution(year, month);
        res.json(distribution);
    }
    catch (error) {
        console.error('Error fetching status distribution:', error);
        res.status(500).json({ error: 'Failed to fetch status distribution' });
    }
});
app.get('/api/attendance/log', async (req, res) => {
    try {
        const year = parseInt(req.query.year) || new Date().getFullYear();
        const month = parseInt(req.query.month) || new Date().getMonth() + 1;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const log = await attendanceService.getAttendanceLog(year, month, page, limit);
        res.json(log);
    }
    catch (error) {
        console.error('Error fetching attendance log:', error);
        res.status(500).json({ error: 'Failed to fetch attendance log' });
    }
});
// ============================================================================
// FILE: backend/routes/employees.routes.ts
// ============================================================================
app.get('/api/employees/total', async (req, res) => {
    try {
        const snapshot = await db.collection('users').get();
        res.json({ total: snapshot.size });
    }
    catch (error) {
        console.error('Error fetching total employees:', error);
        res.status(500).json({ error: 'Failed to fetch total employees' });
    }
});
// Start server
app.listen(port, () => {
    console.log(`✅ Server running at http://localhost:${port}`);
});
export default app;
// ============================================================================
// FILE: .env (Environment Variables)
// ============================================================================
/*
FIREBASE_PROJECT_ID=employeeatt-9e49f
PORT=5000
CORS_ORIGIN=http://localhost:3000
*/
// ============================================================================
// FILE: .env.local (Frontend - in your React app)
// ============================================================================
/*
VITE_API_URL=http://localhost:5000/api
*/
