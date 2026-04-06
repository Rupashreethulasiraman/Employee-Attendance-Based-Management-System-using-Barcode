/**
 * Attendance API Service
 * Handles all API calls to the backend for attendance data
 * This service provides methods to fetch and calculate attendance statistics
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export interface AttendanceStats {
  totalEmployees: number;
  avgAttendanceRate: number;
  totalWorkHours: number;
  overtimeHours: number;
}

export interface WeeklyTrendResponse {
  weeks: {
    weekNumber: number;
    startDate: string;
    endDate: string;
    attendeeCount: number;
  }[];
}

export interface StatusDistributionResponse {
  present: number;
  absent: number;
  onLeave: number;
}

export interface AttendanceLogRecord {
  id: string;
  userId: string;
  userName: string;
  date: string;
  timestamp: string;
  type: 'IN' | 'OUT';
  timeStr: string;
}

class AttendanceApiService {
  /**
   * Fetch attendance statistics for a given month and year
   * @param year - Year (e.g., 2026)
   * @param month - Month (1-12)
   * @returns Promise<AttendanceStats>
   */
  async getAttendanceStats(year: number, month: number): Promise<AttendanceStats> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/attendance/stats?year=${year}&month=${month}`
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch stats: ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching attendance stats:', error);
      throw error;
    }
  }

  /**
   * Fetch total number of employees
   * @returns Promise<number>
   */
  async getTotalEmployees(): Promise<number> {
    try {
      const response = await fetch(`${API_BASE_URL}/employees/total`);
      if (!response.ok) {
        throw new Error(`Failed to fetch total employees: ${response.statusText}`);
      }
      const data = await response.json();
      return data.total;
    } catch (error) {
      console.error('Error fetching total employees:', error);
      throw error;
    }
  }

  /**
   * Fetch average attendance rate
   * @param year - Year (e.g., 2026)
   * @param month - Month (1-12)
   * @returns Promise<number> - Percentage (0-100)
   */
  async getAverageAttendanceRate(year: number, month: number): Promise<number> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/attendance/rate?year=${year}&month=${month}`
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch attendance rate: ${response.statusText}`);
      }
      const data = await response.json();
      return data.rate;
    } catch (error) {
      console.error('Error fetching attendance rate:', error);
      throw error;
    }
  }

  /**
   * Fetch total and overtime work hours
   * @param year - Year (e.g., 2026)
   * @param month - Month (1-12)
   * @returns Promise<{total: number, overtime: number}>
   */
  async getWorkHours(year: number, month: number): Promise<{ total: number; overtime: number }> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/attendance/hours?year=${year}&month=${month}`
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch work hours: ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching work hours:', error);
      throw error;
    }
  }

  /**
   * Fetch weekly attendance trend
   * @param year - Year (e.g., 2026)
   * @param month - Month (1-12)
   * @returns Promise<number[]> - Array of attendance counts per week
   */
  async getWeeklyTrend(year: number, month: number): Promise<number[]> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/attendance/weekly-trend?year=${year}&month=${month}`
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch weekly trend: ${response.statusText}`);
      }
      const data = await response.json();
      return data.trend;
    } catch (error) {
      console.error('Error fetching weekly trend:', error);
      throw error;
    }
  }

  /**
   * Fetch attendance status distribution
   * @param year - Year (e.g., 2026)
   * @param month - Month (1-12)
   * @returns Promise<StatusDistributionResponse>
   */
  async getStatusDistribution(year: number, month: number): Promise<StatusDistributionResponse> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/attendance/distribution?year=${year}&month=${month}`
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch status distribution: ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching status distribution:', error);
      throw error;
    }
  }

  /**
   * Fetch attendance log records paginated
   * @param year - Year (e.g., 2026)
   * @param month - Month (1-12)
   * @param page - Page number (default 1)
   * @param limit - Records per page (default 10)
   * @returns Promise<{records: AttendanceLogRecord[], total: number}>
   */
  async getAttendanceLog(
    year: number,
    month: number,
    page: number = 1,
    limit: number = 10
  ): Promise<{ records: AttendanceLogRecord[]; total: number }> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/attendance/log?year=${year}&month=${month}&page=${page}&limit=${limit}`
      );
      if (!response.ok) {
        throw new Error(`Failed to fetch attendance log: ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching attendance log:', error);
      throw error;
    }
  }

  /**
   * Download attendance report as CSV
   * @param year - Year (e.g., 2026)
   * @param month - Month (1-12)
   */
  async downloadAttendanceReport(year: number, month: number): Promise<void> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/attendance/report/csv?year=${year}&month=${month}`
      );
      if (!response.ok) {
        throw new Error(`Failed to download report: ${response.statusText}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `attendance-report-${year}-${String(month).padStart(2, '0')}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error downloading report:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const attendanceApi = new AttendanceApiService();
