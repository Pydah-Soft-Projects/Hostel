import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarIcon,
  CheckIcon,
  XMarkIcon,
  UserGroupIcon,
  ClockIcon,
  SunIcon,
  MoonIcon,
  StarIcon,
  FunnelIcon,
  EyeIcon,
  ChartBarIcon,
  CalendarDaysIcon,
  DocumentArrowDownIcon,
  ChevronRightIcon
} from '@heroicons/react/24/outline';
import api from '../../utils/axios';
import LoadingSpinner from '../../components/LoadingSpinner';
import { toast } from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useCoursesBranches } from '../../context/CoursesBranchesContext';
import { useDebounce } from '../../hooks/useDebounce';
import XLSX from 'xlsx-js-style';

const getDefaultAcademicYear = () => {
  const year = new Date().getFullYear();
  return `${year}-${year + 1}`;
};

const generateAcademicYears = () => {
  const currentYear = new Date().getFullYear();
  const years = [];
  for (let i = -3; i <= 3; i++) {
    const year = currentYear + i;
    years.push(`${year}-${year + 1}`);
  }
  return years;
};

const formatYearName = (val) => {
  if (val === null || val === undefined || val === '' || val === 'Unspecified') return 'Unspecified Year';
  const str = String(val).trim();
  const num = parseInt(str.replace(/\D/g, ''), 10);
  if (num === 1 || str.toLowerCase().includes('first') || str === '1st' || str === '1') return 'First Year';
  if (num === 2 || str.toLowerCase().includes('second') || str === '2nd' || str === '2') return 'Second Year';
  if (num === 3 || str.toLowerCase().includes('third') || str === '3rd' || str === '3') return 'Third Year';
  if (num === 4 || str.toLowerCase().includes('fourth') || str === '4th' || str === '4') return 'Fourth Year';
  if (num === 5 || str.toLowerCase().includes('fifth') || str === '5th' || str === '5') return 'Fifth Year';
  return str.toLowerCase().endsWith('year') ? str : `${val} Year`;
};

const getYearOrder = (yearStr, rawVal) => {
  const num = parseInt(String(rawVal || yearStr).replace(/\D/g, ''), 10);
  if (!isNaN(num) && num > 0) return num;
  const s = String(yearStr).toLowerCase();
  if (s.includes('first')) return 1;
  if (s.includes('second')) return 2;
  if (s.includes('third')) return 3;
  if (s.includes('fourth')) return 4;
  if (s.includes('fifth')) return 5;
  return 99;
};

const ViewAttendance = ({ onStatsUpdate }) => {
  const { user } = useAuth();
  const { courses, branches, getBranchesByCourse } = useCoursesBranches();
  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [viewMode, setViewMode] = useState('range'); // 'date' or 'range'
  const [expandedColleges, setExpandedColleges] = useState({});

  const toggleCollegeExpand = (collegeName) => {
    setExpandedColleges(prev => ({
      ...prev,
      [collegeName]: !prev[collegeName]
    }));
  };
  const [summaryGroupBy, setSummaryGroupBy] = useState('college');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });
  const [filters, setFilters] = useState({
    studentId: '',
    course: '',
    branch: '',
    gender: '',
    status: '',
    academicYear: '',
    hostel: '',
    category: '',
    roomNumber: ''
  });
  const [hostels, setHostels] = useState([]);
  const [categories, setCategories] = useState([]);
  const [rooms, setRooms] = useState([]);
  // Live = active students (no AY); AY Wise = selected academic year roster
  const [analyticsMode, setAnalyticsMode] = useState('live');
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [statistics, setStatistics] = useState({
    totalStudents: 0,
    morningPresent: 0,
    eveningPresent: 0,
    nightPresent: 0,
    fullyPresent: 0,
    partiallyPresent: 0,
    absent: 0
  });
  const [expandedStudents, setExpandedStudents] = useState(new Set());
  const [generatingExcel, setGeneratingExcel] = useState(false);
  
  // Debounce filters to reduce API calls
  const debouncedFilters = useDebounce(filters, 500);
  const debouncedDateRange = useDebounce(dateRange, 500);
  
  // Memoize filtered branches
  const filteredBranches = useMemo(() => {
    return getBranchesByCourse(filters.course);
  }, [filters.course, getBranchesByCourse]);

  // Helper function to get the appropriate API endpoint based on user role
  const getAttendanceEndpoint = (type) => {
    const userRole = user?.role;

    if (userRole === 'principal') {
      return `/api/attendance/principal/${type}`;
    } else if (userRole === 'warden') {
      return `/api/attendance/warden/${type}`;
    } else {
      // For admin, super_admin, sub_admin
      return `/api/attendance/${type}`;
    }
  };

  useEffect(() => {
    const fetchHostels = async () => {
      try {
        const res = await api.get('/api/hostels');
        if (res.data?.success) {
          setHostels(res.data.data || []);
        }
      } catch (error) {
        console.error('Error fetching hostels:', error);
      }
    };
    fetchHostels();
  }, []);

  useEffect(() => {
    if (!filters.hostel) {
      setCategories([]);
      setRooms([]);
      return;
    }
    const fetchCategoriesAndRooms = async () => {
      try {
        const [catRes, roomRes] = await Promise.all([
          api.get(`/api/hostels/${filters.hostel}/categories`),
          api.get('/api/admin/rooms', {
            params: {
              hostel: filters.hostel,
              ...(filters.category ? { category: filters.category } : {})
            }
          })
        ]);
        if (catRes.data?.success) {
          setCategories(catRes.data.data || []);
        }
        if (roomRes.data?.success) {
          setRooms(roomRes.data.data?.rooms || roomRes.data.data || []);
        }
      } catch (error) {
        console.error('Error fetching categories/rooms:', error);
      }
    };
    fetchCategoriesAndRooms();
  }, [filters.hostel, filters.category]);

  useEffect(() => {
    if (viewMode === 'date') {
      fetchAttendanceForDate();
    } else {
      fetchAttendanceForRange();
    }
  }, [selectedDate, debouncedDateRange, viewMode, debouncedFilters, analyticsMode, filters.academicYear]);

  const buildFilterParams = (base = {}) => {
    const params = new URLSearchParams(base);
    const { studentId, course, branch, gender, status, hostel, category, roomNumber } = debouncedFilters;

    if (studentId?.trim()) params.set('studentId', studentId.trim());
    if (course) params.set('course', course);
    if (branch) params.set('branch', branch);
    if (gender) params.set('gender', gender);
    if (status) params.set('status', status);
    if (hostel) params.set('hostel', hostel);
    if (category) {
      const selectedCat = categories.find(c => c._id === category);
      params.set('category', selectedCat?.name || category);
    }
    if (roomNumber) params.set('roomNumber', roomNumber);
    // Use live filters.academicYear so Live↔AY toggles apply immediately (not after debounce)
    if (analyticsMode === 'ay' && filters.academicYear) {
      params.set('academicYear', filters.academicYear);
    }
    return params;
  };

  const fetchAttendanceForDate = async () => {
    setLoading(true);
    try {
      const params = buildFilterParams({ date: selectedDate });

      const endpoint = getAttendanceEndpoint('date');
      const response = await api.get(`${endpoint}?${params}`);

      if (response.data.success) {
        setAttendance(response.data.data.attendance);
        const stats = response.data.data.statistics || {};
        setStatistics(stats);
        if (onStatsUpdate && response.data.data.statistics) {
          onStatsUpdate({
            totalStudents: stats.totalStudents || 0,
            attendanceTaken: (response.data.data.attendance || []).filter(record => record._id).length
          });
        }
      }
    } catch (error) {
      console.error('Error fetching attendance:', error);
      toast.error('Failed to fetch attendance data');
    } finally {
      setLoading(false);
    }
  };

  const fetchAttendanceForRange = async () => {
    setLoading(true);
    try {
      const params = buildFilterParams({
        startDate: debouncedDateRange.startDate,
        endDate: debouncedDateRange.endDate
      });

      const endpoint = getAttendanceEndpoint('range');
      const response = await api.get(`${endpoint}?${params}`);

      if (response.data.success) {
        const attendanceData = response.data.data.attendance;
        setAttendance(attendanceData);

        // Use statistics from backend
        setStatistics(response.data.data.statistics || {
          totalStudents: response.data.data.totalRecords || attendanceData.length,
          morningPresent: 0,
          eveningPresent: 0,
          nightPresent: 0,
          fullyPresent: 0,
          partiallyPresent: 0,
          absent: 0
        });
      }
    } catch (error) {
      console.error('Error fetching attendance:', error);
      toast.error('Failed to fetch attendance data');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({
      ...prev,
      [name]: value,
      ...(name === 'course' ? { branch: '' } : {}),
      ...(name === 'hostel' ? { category: '', roomNumber: '' } : {}),
      ...(name === 'category' ? { roomNumber: '' } : {})
    }));
  };

  const handleMonthChange = (e) => {
    const monthVal = e.target.value;
    setSelectedMonth(monthVal);
    if (!monthVal) return;
    const [yearStr, monthStr] = monthVal.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    if (!year || !month) return;
    const lastDay = new Date(year, month, 0).getDate();
    setDateRange({
      startDate: `${monthVal}-01`,
      endDate: `${monthVal}-${String(lastDay).padStart(2, '0')}`
    });
  };

  const handleDateRangeFieldChange = (field, value) => {
    setSelectedMonth('');
    setDateRange(prev => ({ ...prev, [field]: value }));
  };

  const hasActiveFilters = Boolean(
    filters.studentId ||
    filters.course ||
    filters.branch ||
    filters.gender ||
    filters.status ||
    filters.hostel ||
    filters.category ||
    filters.roomNumber
  );

  const handleResetFilters = () => {
    setFilters(prev => ({
      studentId: '',
      course: '',
      branch: '',
      gender: '',
      status: '',
      academicYear: prev.academicYear,
      hostel: '',
      category: '',
      roomNumber: ''
    }));
  };

  const handleAnalyticsModeChange = (mode) => {
    setAnalyticsMode(mode);
    setFilters((prev) => ({
      ...prev,
      academicYear: mode === 'ay' ? (prev.academicYear || getDefaultAcademicYear()) : ''
    }));
  };

  const getAttendanceStatus = (record) => {
    if (record.morning && record.evening && record.night) return 'Present';
    if (record.morning || record.evening || record.night) return 'Partial';
    if (record.student?.isOnLeave) return 'On Leave';
    return 'Absent';
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Present': return 'text-green-600 bg-green-50';
      case 'Partial': return 'text-yellow-600 bg-yellow-50';
      case 'Absent': return 'text-red-600 bg-red-50';
      case 'On Leave': return 'text-blue-600 bg-blue-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'Present': return <CheckIcon className="w-4 h-4" />;
      case 'Partial': return <ClockIcon className="w-4 h-4" />;
      case 'Absent': return <XMarkIcon className="w-4 h-4" />;
      case 'On Leave': return <CalendarIcon className="w-4 h-4" />;
      default: return null;
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  // Helper functions to safely get course and branch names
  const getCourseName = (course) => {
    if (!course) return 'N/A';
    if (typeof course === 'object' && course.name) return course.name;
    if (typeof course === 'string') return course;
    return 'N/A';
  };
  const getBranchName = (branch) => {
    if (!branch) return 'N/A';
    if (typeof branch === 'object' && branch.name) return branch.name;
    if (typeof branch === 'string') return branch;
    return 'N/A';
  };

  const toISTDateStr = (d) => {
    if (!d) return null;
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return null;
    return new Date(dt.getTime() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];
  };

  // Organize attendance data by student for date range view
  const organizeAttendanceByStudent = (attendanceData, startDate, endDate) => {
    const dateStrings = (() => {
      if (!startDate || !endDate) return [];
      const start = new Date(`${startDate}T00:00:00.000Z`);
      const end = new Date(`${endDate}T00:00:00.000Z`);
      const out = [];
      for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
        out.push(new Date(d).toISOString().split('T')[0]);
      }
      return out;
    })();

    const dateCount = dateStrings.length;

    const studentMap = new Map(); // studentId -> { student, attendanceRecords, summary }
    const recordByStudentAndDate = new Map(); // studentId -> Map(dateStr -> record)

    attendanceData.forEach(record => {
      const studentId = record.student?._id;
      if (!studentId) return;

      const dateStr = toISTDateStr(record.date);
      if (!dateStr) return;

      if (!studentMap.has(studentId)) {
        studentMap.set(studentId, {
          student: record.student,
          attendanceRecords: [],
          summary: {
            totalDays: dateCount,
            presentDays: 0,
            absentDays: 0,
            partialDays: 0,
            leaveDays: 0,
            attendancePercentage: 0
          }
        });
      }

      if (!recordByStudentAndDate.has(studentId)) {
        recordByStudentAndDate.set(studentId, new Map());
      }
      recordByStudentAndDate.get(studentId).set(dateStr, record);
    });

    // Build a complete day-by-day attendance timeline per student
    studentMap.forEach(studentData => {
      const studentId = studentData.student?._id;
      const perStudentMap = recordByStudentAndDate.get(studentId) || new Map();

      let presentDays = 0;
      let absentDays = 0;
      let partialDays = 0;
      let leaveDays = 0;

      studentData.attendanceRecords = dateStrings.map(dateStr => {
        const existing = perStudentMap.get(dateStr);
        if (existing) return existing;

        // Placeholder when no attendance record exists: treat as Absent (and not On Leave).
        return {
          _id: null,
          date: `${dateStr}T00:00:00.000Z`,
          morning: false,
          evening: false,
          night: false,
          markedBy: null,
          notes: '',
          student: {
            ...studentData.student,
            isOnLeave: false
          }
        };
      });

      studentData.attendanceRecords.forEach(attRecord => {
        const status = getAttendanceStatus(attRecord);
        if (status === 'Present') presentDays++;
        else if (status === 'Absent') absentDays++;
        else if (status === 'Partial') partialDays++;
        else if (status === 'On Leave') leaveDays++;
      });

      const eligibleDays = Math.max(dateCount - leaveDays, 0);
      const effectivePresentDays = presentDays + (partialDays * 0.33);
      studentData.summary.presentDays = presentDays;
      studentData.summary.absentDays = absentDays;
      studentData.summary.partialDays = partialDays;
      studentData.summary.leaveDays = leaveDays;
      studentData.summary.attendancePercentage = eligibleDays > 0
        ? Math.round((effectivePresentDays / eligibleDays) * 100)
        : 0;
    });

    return Array.from(studentMap.values());
  };

  // Memoize organized attendance data
  const organizedAttendance = useMemo(() => {
    if (viewMode === 'date') {
      return attendance;
    }
    return organizeAttendanceByStudent(attendance, dateRange.startDate, dateRange.endDate);
  }, [viewMode, attendance, dateRange.startDate, dateRange.endDate]);

  const attendanceSummary = useMemo(() => {
    const studentSummaries = viewMode === 'date'
      ? attendance.map(record => {
        const status = getAttendanceStatus(record);
        return {
          student: record.student,
          totalDays: 1,
          presentDays: status === 'Present' ? 1 : 0,
          partialDays: status === 'Partial' ? 1 : 0,
          absentDays: status === 'Absent' ? 1 : 0,
          onLeaveDays: status === 'On Leave' ? 1 : 0
        };
      })
      : organizedAttendance.map(({ student, summary, attendanceRecords }) => ({
        student,
        totalDays: summary.totalDays,
        presentDays: summary.presentDays,
        partialDays: summary.partialDays,
        absentDays: summary.absentDays,
        onLeaveDays: attendanceRecords.filter(record => getAttendanceStatus(record) === 'On Leave').length
      }));

    const grouped = new Map();
    studentSummaries.forEach(summary => {
      if (!summary.student) return;
      const courseName = getCourseName(summary.student.course).trim().toLowerCase();
      const courseInfo = courses.find(course => course.name?.trim().toLowerCase() === courseName);
      const collegeName = summary.student.college?.name
        || summary.student.collegeName
        || courseInfo?.college?.name
        || 'Unassigned';
      const rawYear = summary.student.year?.name || summary.student.year || 'Unspecified';

      if (!grouped.has(collegeName)) {
        grouped.set(collegeName, {
          name: collegeName,
          studentCount: 0,
          totalDays: 0,
          eligibleDays: 0,
          presentDays: 0,
          partialDays: 0,
          absentDays: 0,
          onLeaveDays: 0,
          yearsMap: new Map()
        });
      }

      const collegeGroup = grouped.get(collegeName);
      collegeGroup.studentCount += 1;
      collegeGroup.totalDays += summary.totalDays;
      collegeGroup.eligibleDays += Math.max(summary.totalDays - summary.onLeaveDays, 0);
      collegeGroup.presentDays += summary.presentDays;
      collegeGroup.partialDays += summary.partialDays;
      collegeGroup.absentDays += summary.absentDays;
      collegeGroup.onLeaveDays += summary.onLeaveDays;

      // Group by year inside this college
      const formattedYear = formatYearName(rawYear);
      if (!collegeGroup.yearsMap.has(formattedYear)) {
        collegeGroup.yearsMap.set(formattedYear, {
          name: formattedYear,
          rawYear,
          studentCount: 0,
          totalDays: 0,
          eligibleDays: 0,
          presentDays: 0,
          partialDays: 0,
          absentDays: 0,
          onLeaveDays: 0
        });
      }
      const yearGroup = collegeGroup.yearsMap.get(formattedYear);
      yearGroup.studentCount += 1;
      yearGroup.totalDays += summary.totalDays;
      yearGroup.eligibleDays += Math.max(summary.totalDays - summary.onLeaveDays, 0);
      yearGroup.presentDays += summary.presentDays;
      yearGroup.partialDays += summary.partialDays;
      yearGroup.absentDays += summary.absentDays;
      yearGroup.onLeaveDays += summary.onLeaveDays;
    });

    return Array.from(grouped.values())
      .map(group => {
        const years = Array.from(group.yearsMap.values())
          .map(year => ({
            ...year,
            attendancePercentage: year.eligibleDays > 0
              ? Math.round(((year.presentDays + year.partialDays * 0.33) / year.eligibleDays) * 100)
              : 0
          }))
          .sort((a, b) => getYearOrder(a.name, a.rawYear) - getYearOrder(b.name, b.rawYear));

        return {
          ...group,
          attendancePercentage: group.eligibleDays > 0
            ? Math.round(((group.presentDays + group.partialDays * 0.33) / group.eligibleDays) * 100)
            : 0,
          years
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [attendance, organizedAttendance, viewMode, courses]);

  // Get attendance percentage color
  const getPercentageColor = (percentage) => {
    if (percentage >= 90) return 'text-green-600 bg-green-50';
    if (percentage >= 75) return 'text-yellow-600 bg-yellow-50';
    if (percentage >= 60) return 'text-orange-600 bg-orange-50';
    return 'text-red-600 bg-red-50';
  };

  // Get attendance percentage icon
  const getPercentageIcon = (percentage) => {
    if (percentage >= 90) return <CheckIcon className="w-4 h-4" />;
    if (percentage >= 75) return <ClockIcon className="w-4 h-4" />;
    if (percentage >= 60) return <ClockIcon className="w-4 h-4" />;
    return <XMarkIcon className="w-4 h-4" />;
  };

  // Toggle expanded student details
  const toggleStudentExpansion = (studentId) => {
    setExpandedStudents(prev => {
      const newSet = new Set(prev);
      if (newSet.has(studentId)) {
        newSet.delete(studentId);
      } else {
        newSet.add(studentId);
      }
      return newSet;
    });
  };

  // Get organized data for display (now using memoized version)
  const getDisplayData = () => {
    return organizedAttendance;
  };

  // Generate Excel Report (Hierarchical: Hostel -> Category -> Room -> Students)
  const generateExcel = async () => {
    if (attendance.length === 0) {
      toast.error('No attendance data to generate report');
      return;
    }

    setGeneratingExcel(true);
    try {
      const toISTDateKey = (d) => {
        if (!d) return '';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return '';
        const ist = new Date(dt.getTime() + 5.5 * 60 * 60 * 1000);
        const y = ist.getUTCFullYear();
        const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
        const day = String(ist.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };

      const resolveHostelName = (hostelVal) => {
        if (!hostelVal) return 'Unassigned Hostel';
        if (typeof hostelVal === 'object' && hostelVal.name) return hostelVal.name;
        const found = hostels.find(h => String(h._id) === String(hostelVal));
        if (found?.name) return found.name;
        const str = String(hostelVal);
        return /^[0-9a-f]{24}$/i.test(str) ? 'Hostel' : str;
      };

      const resolveCategoryName = (catVal) => {
        if (!catVal) return '-';
        if (typeof catVal === 'object' && catVal.name) return catVal.name;
        const found = categories.find(c => String(c._id) === String(catVal));
        if (found?.name) return found.name;
        const str = String(catVal);
        return /^[0-9a-f]{24}$/i.test(str) ? '-' : str;
      };

      // Normalize both 'date' and 'range' modes into unified student entries
      const normalizedEntries = viewMode === 'date'
        ? organizedAttendance
            .filter(rec => rec?.student)
            .map(rec => {
              const stStatus = getAttendanceStatus(rec);
              const presentDays = stStatus === 'Present' ? 1 : 0;
              const partialDays = stStatus === 'Partial' ? 1 : 0;
              const absentDays = stStatus === 'Absent' ? 1 : 0;
              const leaveDays = stStatus === 'On Leave' ? 1 : 0;
              const eligible = Math.max(1 - leaveDays, 0);
              const pct = eligible > 0 ? Math.round(((presentDays + partialDays * 0.33) / eligible) * 100) : 0;
              return {
                student: rec.student,
                attendanceRecords: [rec],
                summary: {
                  totalDays: 1,
                  presentDays,
                  partialDays,
                  absentDays,
                  leaveDays,
                  attendancePercentage: pct
                }
              };
            })
        : organizedAttendance.filter(entry => entry?.student);

      if (normalizedEntries.length === 0) {
        toast.error('No attendance data to generate report');
        return;
      }

      // Build ordered date list
      const dateList = viewMode === 'date'
        ? [selectedDate]
        : (() => {
            const firstRecs = normalizedEntries[0]?.attendanceRecords || [];
            return firstRecs.map(r => toISTDateKey(r.date)).filter(Boolean);
          })();

      const formatShortDate = (isoDate) => {
        const [y, m, d] = String(isoDate).split('-').map(Number);
        if (!y || !m || !d) return isoDate;
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${String(d).padStart(2, '0')} ${months[m - 1] || ''}`;
      };

      const formatCellDayCode = (rec) => {
        if (!rec) return { text: '-', status: 'none' };
        const st = getAttendanceStatus(rec);
        if (st === 'On Leave') return { text: 'L', status: 'leave' };
        if (st === 'Present') return { text: 'P', status: 'present' };
        if (st === 'Absent') return { text: 'A', status: 'absent' };
        const parts = [];
        if (rec.morning) parts.push('M');
        if (rec.evening) parts.push('E');
        if (rec.night) parts.push('N');
        return { text: parts.length > 0 ? parts.join('/') : 'PT', status: 'partial' };
      };

      // Fetch rooms so Hostel & Category reflect the physical Room's category (matching Electricity Bill Report)
      const roomMetaByHostelAndNum = new Map();
      const roomMetaByNum = new Map();
      try {
        const roomsEndpoint = user?.role === 'warden' ? '/api/rooms/warden' : '/api/admin/rooms';
        const roomsRes = await api.get(roomsEndpoint);
        const allRooms = roomsRes.data?.data?.rooms || roomsRes.data?.data || [];
        allRooms.forEach(rm => {
          const rNum = rm.roomNumber ? String(rm.roomNumber) : '';
          if (!rNum) return;
          const rHostelId = rm.hostel?._id ? String(rm.hostel._id) : (rm.hostel ? String(rm.hostel) : '');
          const meta = {
            hostelLabel: resolveHostelName(rm.hostel),
            categoryLabel: resolveCategoryName(rm.category)
          };
          if (rHostelId) {
            roomMetaByHostelAndNum.set(`${rHostelId}|${rNum}`, meta);
          }
          if (!roomMetaByNum.has(rNum)) {
            roomMetaByNum.set(rNum, meta);
          }
        });
      } catch (rmErr) {
        console.warn('Could not fetch rooms metadata for Excel grouping, falling back to student fields:', rmErr);
      }

      // Group hierarchically: Hostel -> Category -> Room -> Students
      const hostelCatMap = new Map();
      normalizedEntries.forEach(entry => {
        const st = entry.student;
        const roomLabel = st.roomNumber ? String(st.roomNumber) : 'Unassigned';
        const stHostelId = st.hostel?._id ? String(st.hostel._id) : (st.hostel ? String(st.hostel) : '');
        const roomMeta =
          (stHostelId && roomLabel !== 'Unassigned' ? roomMetaByHostelAndNum.get(`${stHostelId}|${roomLabel}`) : null) ||
          (roomLabel !== 'Unassigned' ? roomMetaByNum.get(roomLabel) : null);

        const hostelLabel = roomMeta?.hostelLabel || resolveHostelName(st.hostel);
        const categoryLabel = (roomMeta?.categoryLabel && roomMeta.categoryLabel !== '-')
          ? roomMeta.categoryLabel
          : resolveCategoryName(st.category);
        const hcKey = `${hostelLabel}__${categoryLabel}`;

        if (!hostelCatMap.has(hcKey)) {
          hostelCatMap.set(hcKey, {
            hostelLabel,
            categoryLabel,
            roomsMap: new Map()
          });
        }
        const hcGroup = hostelCatMap.get(hcKey);
        if (!hcGroup.roomsMap.has(roomLabel)) {
          hcGroup.roomsMap.set(roomLabel, []);
        }
        hcGroup.roomsMap.get(roomLabel).push(entry);
      });

      const sortedGroups = Array.from(hostelCatMap.values())
        .sort((a, b) => {
          const hCmp = a.hostelLabel.localeCompare(b.hostelLabel, undefined, { numeric: true });
          if (hCmp !== 0) return hCmp;
          return a.categoryLabel.localeCompare(b.categoryLabel, undefined, { numeric: true });
        })
        .map(g => ({
          ...g,
          rooms: Array.from(g.roomsMap.entries())
            .sort(([rA], [rB]) => String(rA).localeCompare(String(rB), undefined, { numeric: true }))
            .map(([roomNumber, students]) => ({
              roomNumber,
              students: students.sort((a, b) =>
                String(a.student.name || '').localeCompare(String(b.student.name || ''))
              )
            }))
        }));

      // Shared styles
      const thinBorder = {
        top: { style: 'thin', color: { rgb: 'CBD5E1' } },
        bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
        left: { style: 'thin', color: { rgb: 'CBD5E1' } },
        right: { style: 'thin', color: { rgb: 'CBD5E1' } }
      };
      const darkBorder = {
        top: { style: 'thin', color: { rgb: '94A3B8' } },
        bottom: { style: 'thin', color: { rgb: '94A3B8' } },
        left: { style: 'thin', color: { rgb: '94A3B8' } },
        right: { style: 'thin', color: { rgb: '94A3B8' } }
      };

      const fixedHeaders = [
        '#',
        'Student Name',
        'Admission No',
        'PIN / Roll No',
        'Course & Branch',
        'Total Days',
        'Present',
        'Partial',
        'Absent',
        'Leave',
        'Attendance %'
      ];
      const allHeaders = [...fixedHeaders, ...dateList.map(formatShortDate)];
      const totalCols = allHeaders.length;
      const lastColIdx = totalCols - 1;

      // Active filter summary string
      const activeFilterParts = [];
      if (filters.hostel) activeFilterParts.push(`Hostel: ${resolveHostelName(filters.hostel)}`);
      if (filters.category) activeFilterParts.push(`Category: ${resolveCategoryName(filters.category)}`);
      if (filters.roomNumber) activeFilterParts.push(`Room: ${filters.roomNumber}`);
      if (filters.course) activeFilterParts.push(`Course: ${getCourseName(filters.course)}`);
      if (filters.branch) activeFilterParts.push(`Branch: ${getBranchName(filters.branch)}`);
      if (filters.gender) activeFilterParts.push(`Gender: ${filters.gender}`);
      if (filters.status) activeFilterParts.push(`Status: ${filters.status}`);
      if (filters.studentId?.trim()) activeFilterParts.push(`Search: ${filters.studentId.trim()}`);
      if (analyticsMode === 'ay' && filters.academicYear) activeFilterParts.push(`AY: ${filters.academicYear}`);

      const periodLabel = viewMode === 'date'
        ? `Date: ${selectedDate}`
        : `Period: ${dateRange.startDate} to ${dateRange.endDate}`;
      const filterSummary = activeFilterParts.length > 0
        ? activeFilterParts.join('  |  ')
        : 'All Students';

      // Overall totals for KPI strip
      const overallTotals = normalizedEntries.reduce(
        (acc, e) => {
          acc.students += 1;
          acc.totalDays += e.summary.totalDays || 0;
          acc.present += e.summary.presentDays || 0;
          acc.partial += e.summary.partialDays || 0;
          acc.absent += e.summary.absentDays || 0;
          acc.leave += e.summary.leaveDays || 0;
          return acc;
        },
        { students: 0, totalDays: 0, present: 0, partial: 0, absent: 0, leave: 0 }
      );
      const overallEligible = Math.max(overallTotals.totalDays - overallTotals.leave, 0);
      const overallAvgPct = overallEligible > 0
        ? Math.round(((overallTotals.present + overallTotals.partial * 0.33) / overallEligible) * 100)
        : 0;

      const aoa = [];
      const merges = [];
      const rowMeta = []; // stores styling instructions per row index

      // Row 0: Title Banner
      aoa.push(['PYDAH HOSTEL MANAGEMENT SYSTEM — ATTENDANCE REPORT', ...Array(lastColIdx).fill('')]);
      merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } });
      rowMeta.push({ type: 'title' });

      // Row 1: Period + Filters
      aoa.push([
        `Generated: ${new Date().toLocaleString('en-IN')}   |   ${periodLabel}   |   Filters: ${filterSummary}`,
        ...Array(lastColIdx).fill('')
      ]);
      merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } });
      rowMeta.push({ type: 'subtitle' });

      // Row 2: Blank spacer
      aoa.push(Array(totalCols).fill(''));
      rowMeta.push({ type: 'spacer' });

      // Row 3 & 4: KPI Summary Strip
      aoa.push([
        'Total Students',
        'Total Student-Days',
        'Present Days',
        'Partial Days',
        'Absent Days',
        'On Leave Days',
        'Overall Attendance %',
        ...Array(Math.max(0, totalCols - 7)).fill('')
      ]);
      rowMeta.push({ type: 'kpiHeader' });

      aoa.push([
        overallTotals.students,
        overallTotals.totalDays,
        overallTotals.present,
        overallTotals.partial,
        overallTotals.absent,
        overallTotals.leave,
        `${overallAvgPct}%`,
        ...Array(Math.max(0, totalCols - 7)).fill('')
      ]);
      rowMeta.push({ type: 'kpiValue' });

      // Row 5: Legend row
      aoa.push([
        'Legend:  P = Full Present  |  M/E/N = Partial (Sessions Present)  |  A = Absent  |  L = On Approved Leave  |  - = Not Marked',
        ...Array(lastColIdx).fill('')
      ]);
      merges.push({ s: { r: 5, c: 0 }, e: { r: 5, c: lastColIdx } });
      rowMeta.push({ type: 'legend' });

      // Row 6: Blank spacer
      aoa.push(Array(totalCols).fill(''));
      rowMeta.push({ type: 'spacer' });

      // Room Summary sheet rows
      const roomSummaryRows = [];

      // Hierarchical body
      sortedGroups.forEach((group) => {
        const groupBannerRowIdx = aoa.length;
        aoa.push([
          `${group.hostelLabel.toUpperCase()} — CATEGORY ${group.categoryLabel.toUpperCase()}`,
          ...Array(lastColIdx).fill('')
        ]);
        merges.push({ s: { r: groupBannerRowIdx, c: 0 }, e: { r: groupBannerRowIdx, c: lastColIdx } });
        rowMeta.push({ type: 'groupBanner' });

        group.rooms.forEach((roomBlock) => {
          const roomTotals = roomBlock.students.reduce(
            (acc, e) => {
              acc.totalDays += e.summary.totalDays || 0;
              acc.present += e.summary.presentDays || 0;
              acc.partial += e.summary.partialDays || 0;
              acc.absent += e.summary.absentDays || 0;
              acc.leave += e.summary.leaveDays || 0;
              return acc;
            },
            { totalDays: 0, present: 0, partial: 0, absent: 0, leave: 0 }
          );
          const roomEligible = Math.max(roomTotals.totalDays - roomTotals.leave, 0);
          const roomAvgPct = roomEligible > 0
            ? Math.round(((roomTotals.present + roomTotals.partial * 0.33) / roomEligible) * 100)
            : 0;

          roomSummaryRows.push({
            hostel: group.hostelLabel,
            category: group.categoryLabel,
            roomNumber: roomBlock.roomNumber,
            studentCount: roomBlock.students.length,
            ...roomTotals,
            avgPct: roomAvgPct
          });

          // Room sub-header
          const roomHeaderRowIdx = aoa.length;
          aoa.push([
            `Room ${roomBlock.roomNumber}   |   Students: ${roomBlock.students.length}   |   Room Attendance: ${roomAvgPct}%`,
            ...Array(lastColIdx).fill('')
          ]);
          merges.push({ s: { r: roomHeaderRowIdx, c: 0 }, e: { r: roomHeaderRowIdx, c: lastColIdx } });
          rowMeta.push({ type: 'roomHeader' });

          // Table header row
          aoa.push(allHeaders);
          rowMeta.push({ type: 'tableHeader' });

          // Student rows
          roomBlock.students.forEach((entry, sIdx) => {
            const st = entry.student;
            const recByDate = new Map();
            (entry.attendanceRecords || []).forEach(r => {
              const dk = toISTDateKey(r.date);
              if (dk) recByDate.set(dk, r);
            });

            const courseName = getCourseName(st.course);
            const branchName = getBranchName(st.branch);
            const courseBranch = [courseName, branchName].filter(Boolean).join(' - ') || '-';

            const dayCells = dateList.map(d => formatCellDayCode(recByDate.get(d)));

            aoa.push([
              sIdx + 1,
              st.name || 'Unknown',
              st.admissionNumber || '-',
              st.pin_no || st.rollNumber || '-',
              courseBranch,
              entry.summary.totalDays,
              entry.summary.presentDays,
              entry.summary.partialDays,
              entry.summary.absentDays,
              entry.summary.leaveDays,
              `${entry.summary.attendancePercentage}%`,
              ...dayCells.map(dc => dc.text)
            ]);
            rowMeta.push({
              type: 'studentRow',
              zebra: sIdx % 2 === 1,
              pct: entry.summary.attendancePercentage,
              dayStatuses: dayCells.map(dc => dc.status)
            });
          });

          // Room total / summary row
          aoa.push([
            '',
            `Room ${roomBlock.roomNumber} Total (${roomBlock.students.length} students)`,
            '',
            '',
            '',
            roomTotals.totalDays,
            roomTotals.present,
            roomTotals.partial,
            roomTotals.absent,
            roomTotals.leave,
            `${roomAvgPct}%`,
            ...Array(dateList.length).fill('')
          ]);
          rowMeta.push({ type: 'roomTotal' });

          // Blank spacer between rooms
          aoa.push(Array(totalCols).fill(''));
          rowMeta.push({ type: 'spacer' });
        });
      });

      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.aoa_to_sheet(aoa);
      worksheet['!merges'] = merges;

      // Row heights
      worksheet['!rows'] = rowMeta.map((meta) => {
        if (meta.type === 'title') return { hpt: 28 };
        if (meta.type === 'subtitle') return { hpt: 20 };
        if (meta.type === 'groupBanner') return { hpt: 24 };
        if (meta.type === 'roomHeader') return { hpt: 21 };
        if (meta.type === 'tableHeader') return { hpt: 22 };
        if (meta.type === 'roomTotal') return { hpt: 20 };
        if (meta.type === 'spacer') return { hpt: 10 };
        return { hpt: 19 };
      });

      // Column widths
      const colWidths = [
        { wch: 5 },  // #
        { wch: 26 }, // Student Name
        { wch: 15 }, // Admission No
        { wch: 16 }, // PIN / Roll No
        { wch: 22 }, // Course & Branch
        { wch: 11 }, // Total Days
        { wch: 9 },  // Present
        { wch: 9 },  // Partial
        { wch: 9 },  // Absent
        { wch: 9 },  // Leave
        { wch: 13 }, // Attendance %
        ...dateList.map(() => ({ wch: 8 }))
      ];
      worksheet['!cols'] = colWidths;

      // Apply rich styles cell by cell
      for (let r = 0; r < aoa.length; r++) {
        const meta = rowMeta[r];
        if (!meta || meta.type === 'spacer') continue;

        for (let c = 0; c < totalCols; c++) {
          const cellRef = XLSX.utils.encode_cell({ r, c });
          if (!worksheet[cellRef]) {
            worksheet[cellRef] = { t: 's', v: '' };
          }

          if (meta.type === 'title') {
            worksheet[cellRef].s = {
              font: { bold: true, sz: 14, color: { rgb: 'FFFFFF' } },
              fill: { fgColor: { rgb: '0F172A' } },
              alignment: { horizontal: 'center', vertical: 'center' }
            };
          } else if (meta.type === 'subtitle') {
            worksheet[cellRef].s = {
              font: { sz: 10, color: { rgb: '334155' } },
              fill: { fgColor: { rgb: 'F1F5F9' } },
              alignment: { horizontal: 'center', vertical: 'center' },
              border: thinBorder
            };
          } else if (meta.type === 'kpiHeader' && c < 7) {
            worksheet[cellRef].s = {
              font: { bold: true, sz: 10, color: { rgb: '0F172A' } },
              fill: { fgColor: { rgb: 'E2E8F0' } },
              alignment: { horizontal: 'center', vertical: 'center' },
              border: darkBorder
            };
          } else if (meta.type === 'kpiValue' && c < 7) {
            const kpiColors = ['1E40AF', '0F172A', '166534', '92400E', '991B1B', '1D4ED8', '0F766E'];
            worksheet[cellRef].s = {
              font: { bold: true, sz: 12, color: { rgb: kpiColors[c] || '0F172A' } },
              fill: { fgColor: { rgb: 'F8FAFC' } },
              alignment: { horizontal: 'center', vertical: 'center' },
              border: darkBorder
            };
          } else if (meta.type === 'legend') {
            worksheet[cellRef].s = {
              font: { italic: true, sz: 9, color: { rgb: '475569' } },
              fill: { fgColor: { rgb: 'F8FAFC' } },
              alignment: { horizontal: 'left', vertical: 'center' }
            };
          } else if (meta.type === 'groupBanner') {
            worksheet[cellRef].s = {
              font: { bold: true, sz: 11, color: { rgb: '0F172A' } },
              fill: { fgColor: { rgb: 'CBD5E1' } },
              alignment: { horizontal: 'center', vertical: 'center' },
              border: darkBorder
            };
          } else if (meta.type === 'roomHeader') {
            worksheet[cellRef].s = {
              font: { bold: true, sz: 10, color: { rgb: '1E3A8A' } },
              fill: { fgColor: { rgb: 'EFF6FF' } },
              alignment: { horizontal: 'left', vertical: 'center' },
              border: darkBorder
            };
          } else if (meta.type === 'tableHeader') {
            worksheet[cellRef].s = {
              font: { bold: true, sz: 10, color: { rgb: 'FFFFFF' } },
              fill: { fgColor: { rgb: '1E3A8A' } },
              alignment: {
                horizontal: c >= 1 && c <= 4 ? 'left' : 'center',
                vertical: 'center',
                wrapText: true
              },
              border: darkBorder
            };
          } else if (meta.type === 'studentRow') {
            const bgRgb = meta.zebra ? 'F8FAFC' : 'FFFFFF';
            let fillRgb = bgRgb;
            let textRgb = '0F172A';
            let bold = false;

            if (c === 6) { textRgb = '166534'; bold = true; }
            else if (c === 7) { textRgb = '92400E'; }
            else if (c === 8) { textRgb = '991B1B'; bold = true; }
            else if (c === 9) { textRgb = '1D4ED8'; }
            else if (c === 10) {
              bold = true;
              if (meta.pct >= 90) { fillRgb = 'DCFCE7'; textRgb = '166534'; }
              else if (meta.pct >= 75) { fillRgb = 'FEF3C7'; textRgb = '92400E'; }
              else { fillRgb = 'FEE2E2'; textRgb = '991B1B'; }
            } else if (c >= 11) {
              const ds = meta.dayStatuses[c - 11];
              if (ds === 'present') { fillRgb = 'DCFCE7'; textRgb = '166534'; bold = true; }
              else if (ds === 'partial') { fillRgb = 'FEF3C7'; textRgb = '92400E'; bold = true; }
              else if (ds === 'absent') { fillRgb = 'FEE2E2'; textRgb = '991B1B'; bold = true; }
              else if (ds === 'leave') { fillRgb = 'DBEAFE'; textRgb = '1E40AF'; bold = true; }
              else { textRgb = '94A3B8'; }
            }

            worksheet[cellRef].s = {
              font: { sz: 10, bold, color: { rgb: textRgb } },
              fill: { fgColor: { rgb: fillRgb } },
              alignment: {
                horizontal: c >= 1 && c <= 4 ? 'left' : 'center',
                vertical: 'center'
              },
              border: thinBorder
            };
          } else if (meta.type === 'roomTotal') {
            worksheet[cellRef].s = {
              font: { bold: true, sz: 10, color: { rgb: '0F172A' } },
              fill: { fgColor: { rgb: 'F1F5F9' } },
              alignment: {
                horizontal: c === 1 ? 'left' : 'center',
                vertical: 'center'
              },
              border: darkBorder
            };
          }
        }
      }

      XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance Report');

      // Sheet 2: Room Summary
      const sumHeaders = [
        'Hostel',
        'Category',
        'Room',
        'Students',
        'Total Days',
        'Present',
        'Partial',
        'Absent',
        'Leave',
        'Attendance %'
      ];
      const sumAoa = [
        ['ROOM-WISE ATTENDANCE SUMMARY', ...Array(sumHeaders.length - 1).fill('')],
        [`${periodLabel}   |   Filters: ${filterSummary}`, ...Array(sumHeaders.length - 1).fill('')],
        sumHeaders,
        ...roomSummaryRows.map(r => [
          r.hostel,
          r.category,
          r.roomNumber,
          r.studentCount,
          r.totalDays,
          r.present,
          r.partial,
          r.absent,
          r.leave,
          `${r.avgPct}%`
        ]),
        [
          'GRAND TOTAL',
          '',
          `${roomSummaryRows.length} Rooms`,
          overallTotals.students,
          overallTotals.totalDays,
          overallTotals.present,
          overallTotals.partial,
          overallTotals.absent,
          overallTotals.leave,
          `${overallAvgPct}%`
        ]
      ];

      const summarySheet = XLSX.utils.aoa_to_sheet(sumAoa);
      summarySheet['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: sumHeaders.length - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: sumHeaders.length - 1 } }
      ];
      summarySheet['!cols'] = [
        { wch: 20 },
        { wch: 12 },
        { wch: 12 },
        { wch: 11 },
        { wch: 12 },
        { wch: 10 },
        { wch: 10 },
        { wch: 10 },
        { wch: 10 },
        { wch: 14 }
      ];
      summarySheet['!rows'] = sumAoa.map((_, idx) => ({ hpt: idx === 0 ? 26 : idx === 2 ? 22 : 19 }));

      for (let r = 0; r < sumAoa.length; r++) {
        for (let c = 0; c < sumHeaders.length; c++) {
          const ref = XLSX.utils.encode_cell({ r, c });
          if (!summarySheet[ref]) summarySheet[ref] = { t: 's', v: '' };
          if (r === 0) {
            summarySheet[ref].s = {
              font: { bold: true, sz: 13, color: { rgb: 'FFFFFF' } },
              fill: { fgColor: { rgb: '0F172A' } },
              alignment: { horizontal: 'center', vertical: 'center' }
            };
          } else if (r === 1) {
            summarySheet[ref].s = {
              font: { sz: 10, color: { rgb: '334155' } },
              fill: { fgColor: { rgb: 'F1F5F9' } },
              alignment: { horizontal: 'center', vertical: 'center' },
              border: thinBorder
            };
          } else if (r === 2) {
            summarySheet[ref].s = {
              font: { bold: true, sz: 10, color: { rgb: 'FFFFFF' } },
              fill: { fgColor: { rgb: '1E3A8A' } },
              alignment: { horizontal: c <= 2 ? 'left' : 'center', vertical: 'center' },
              border: darkBorder
            };
          } else if (r === sumAoa.length - 1) {
            summarySheet[ref].s = {
              font: { bold: true, sz: 10, color: { rgb: '0F172A' } },
              fill: { fgColor: { rgb: 'E2E8F0' } },
              alignment: { horizontal: c <= 2 ? 'left' : 'center', vertical: 'center' },
              border: darkBorder
            };
          } else {
            summarySheet[ref].s = {
              font: { sz: 10, color: { rgb: '0F172A' }, bold: c === 9 },
              fill: { fgColor: { rgb: r % 2 === 0 ? 'F8FAFC' : 'FFFFFF' } },
              alignment: { horizontal: c <= 2 ? 'left' : 'center', vertical: 'center' },
              border: thinBorder
            };
          }
        }
      }

      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Room Summary');

      const timestamp = new Date().toISOString().slice(0, 10);
      const filename = `attendance_report_${viewMode === 'date' ? selectedDate : `${dateRange.startDate}_to_${dateRange.endDate}`}_${timestamp}.xlsx`;
      XLSX.writeFile(workbook, filename);

      toast.success('Excel report generated successfully');
    } catch (error) {
      console.error('Error generating Excel:', error);
      toast.error('Failed to generate Excel report');
    } finally {
      setGeneratingExcel(false);
    }
  };

  return (
    <div className="p-3 sm:p-4 lg:p-6">
      {/* Action Controls */}
      <div className="flex justify-end mb-4 sm:mb-6">
        <button
          onClick={generateExcel}
          disabled={generatingExcel || attendance.length === 0}
          className="flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors touch-manipulation w-full sm:w-auto"
        >
          {generatingExcel ? (
            <LoadingSpinner size="sm" />
          ) : (
            <DocumentArrowDownIcon className="w-4 h-4" />
          )}
          {generatingExcel ? 'Generating...' : 'Generate Excel'}
        </button>
      </div>

      {/* Statistics */}
      {viewMode === 'date' && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-lg shadow-sm p-3 sm:p-4 lg:p-6 mb-4 sm:mb-6"
        >
          <h2 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
            <ChartBarIcon className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
            Attendance Statistics
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2 sm:gap-4">
            <div className="text-center">
              <p className="text-xs sm:text-sm text-gray-500">Total Students</p>
              <p className="text-lg sm:text-2xl font-bold text-blue-600">{statistics.totalStudents}</p>
            </div>
            <div className="text-center">
              <p className="text-xs sm:text-sm text-gray-500">Morning Present</p>
              <p className="text-lg sm:text-2xl font-bold text-yellow-600">{statistics.morningPresent}</p>
            </div>
            <div className="text-center">
              <p className="text-xs sm:text-sm text-gray-500">Evening Present</p>
              <p className="text-lg sm:text-2xl font-bold text-purple-600">{statistics.eveningPresent}</p>
            </div>
            <div className="text-center">
              <p className="text-xs sm:text-sm text-gray-500">Night Present</p>
              <p className="text-lg sm:text-2xl font-bold text-indigo-600">{statistics.nightPresent}</p>
            </div>
            <div className="text-center">
              <p className="text-xs sm:text-sm text-gray-500">Fully Present</p>
              <p className="text-lg sm:text-2xl font-bold text-green-600">{statistics.fullyPresent}</p>
            </div>
            <div className="text-center">
              <p className="text-xs sm:text-sm text-gray-500">Partially Present</p>
              <p className="text-lg sm:text-2xl font-bold text-orange-600">{statistics.partiallyPresent}</p>
            </div>
            <div className="text-center">
              <p className="text-xs sm:text-sm text-gray-500">Absent</p>
              <p className="text-lg sm:text-2xl font-bold text-red-600">{statistics.absent}</p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Mobile Filter Toggle */}
      <div className="lg:hidden mb-3">
        <button
          onClick={() => setShowMobileFilters(prev => !prev)}
          className="w-full bg-white rounded-lg shadow-sm border border-gray-200 p-3 flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <FunnelIcon className="w-4 h-4 text-blue-600" />
            <span className="text-sm font-medium text-gray-900">Filters &amp; Date Range</span>
            {hasActiveFilters && (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-100 text-blue-700 rounded-full">
                Active
              </span>
            )}
          </div>
          <svg
            className={`w-4 h-4 text-gray-500 transition-transform duration-200 ${showMobileFilters ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>

      {/* Responsive Controls (Mobile collapsible + Desktop always visible) */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className={`${showMobileFilters ? 'block' : 'hidden'} lg:block bg-white rounded-lg shadow-sm border border-gray-100 p-3 sm:p-4 lg:p-5 mb-4 sm:mb-6`}
      >
        <div className="space-y-4">
          {/* Row 1: Month Picker, Start Date, End Date, Roster Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 sm:gap-4 items-end">
            <div className="lg:col-span-3">
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                Month <span className="text-[11px] font-normal text-gray-400">(Quick select)</span>
              </label>
              <input
                type="month"
                value={selectedMonth}
                onChange={handleMonthChange}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={dateRange.startDate}
                onChange={(e) => handleDateRangeFieldChange('startDate', e.target.value)}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={dateRange.endDate}
                onChange={(e) => handleDateRangeFieldChange('endDate', e.target.value)}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-5">
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                Roster mode
                {analyticsMode === 'ay' && filters.academicYear ? (
                  <span className="ml-1 text-blue-700 font-medium">· {filters.academicYear}</span>
                ) : (
                  <span className="ml-1 text-green-700 font-medium">· Live</span>
                )}
              </label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <div className="relative grid grid-cols-2 items-center bg-gray-200/80 p-1 rounded-xl flex-1 min-w-[11rem] border border-gray-300/60 shadow-inner">
                  <motion.div
                    className="absolute top-1 bottom-1 bg-blue-600 rounded-lg shadow-md"
                    initial={false}
                    animate={{
                      left: analyticsMode === 'live' ? '4px' : 'calc(50% + 2px)',
                      width: 'calc(50% - 6px)'
                    }}
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                  />
                  <button
                    type="button"
                    onClick={() => handleAnalyticsModeChange('live')}
                    className={`relative z-10 py-1.5 text-xs sm:text-sm font-medium text-center transition-colors duration-200 select-none ${
                      analyticsMode === 'live' ? 'text-white' : 'text-gray-700 hover:text-gray-900'
                    }`}
                  >
                    Live
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAnalyticsModeChange('ay')}
                    className={`relative z-10 py-1.5 text-xs sm:text-sm font-medium text-center transition-colors duration-200 select-none ${
                      analyticsMode === 'ay' ? 'text-white' : 'text-gray-700 hover:text-gray-900'
                    }`}
                  >
                    AY Wise
                  </button>
                </div>
                <select
                  name="academicYear"
                  value={filters.academicYear}
                  onChange={handleFilterChange}
                  disabled={analyticsMode === 'live'}
                  className={`w-36 shrink-0 px-2.5 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm ${
                    analyticsMode === 'live'
                      ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed opacity-60'
                      : 'border-gray-300 bg-white'
                  }`}
                  title={analyticsMode === 'live' ? 'Switch to AY Wise to select academic year' : 'Select Academic Year'}
                >
                  {generateAcademicYears().map(year => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Row 2: Hostel -> Category -> Room */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-3 border-t border-gray-100">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Hostel</label>
              <select
                name="hostel"
                value={filters.hostel}
                onChange={handleFilterChange}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              >
                <option value="">All Hostels</option>
                {hostels.map(h => (
                  <option key={h._id} value={h._id}>
                    {h.name}{h.code ? ` (${h.code})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Category</label>
              <select
                name="category"
                value={filters.category}
                onChange={handleFilterChange}
                disabled={!filters.hostel}
                className={`w-full px-2.5 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm ${
                  !filters.hostel
                    ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                    : 'border-gray-300 bg-white'
                }`}
              >
                <option value="">All Categories</option>
                {categories.map(cat => (
                  <option key={cat._id} value={cat._id}>
                    {cat.name}{cat.code ? ` (${cat.code})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Room</label>
              <select
                name="roomNumber"
                value={filters.roomNumber}
                onChange={handleFilterChange}
                disabled={!filters.hostel}
                className={`w-full px-2.5 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm ${
                  !filters.hostel
                    ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                    : 'border-gray-300 bg-white'
                }`}
              >
                <option value="">All Rooms</option>
                {rooms.map(r => (
                  <option key={r._id} value={r.roomNumber}>
                    Room {r.roomNumber}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 3: Status, Course, Branch, Gender, Search Student */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 pt-3 border-t border-gray-100">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                name="status"
                value={filters.status}
                onChange={handleFilterChange}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              >
                <option value="">All Status</option>
                <option value="Present">Present</option>
                <option value="Partial">Partial</option>
                <option value="Absent">Absent</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Course</label>
              <select
                name="course"
                value={filters.course}
                onChange={handleFilterChange}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              >
                <option value="">All Courses</option>
                {courses.map(course => (
                  <option key={course._id} value={course._id}>{course.name} ({course.code})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Branch</label>
              <select
                name="branch"
                value={filters.branch}
                onChange={handleFilterChange}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              >
                <option value="">All Branches</option>
                {filteredBranches.map(branch => (
                  <option key={branch._id} value={branch._id}>{branch.name} ({branch.code})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Gender</label>
              <select
                name="gender"
                value={filters.gender}
                onChange={handleFilterChange}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              >
                <option value="">All</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Search student</label>
              <input
                type="text"
                name="studentId"
                value={filters.studentId}
                onChange={handleFilterChange}
                placeholder="Name, roll no, or admission no"
                className="w-full px-2.5 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm bg-white"
              />
            </div>
          </div>

          {/* Footer actions: Reset Filters + Mobile Excel Export */}
          {(hasActiveFilters || true) && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2">
              <div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
                  >
                    <XMarkIcon className="w-3.5 h-3.5" />
                    Reset Filters
                  </button>
                )}
              </div>
              <div className="lg:hidden">
                <button
                  onClick={generateExcel}
                  disabled={generatingExcel || attendance.length === 0}
                  className={`w-full sm:w-auto flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${generatingExcel || attendance.length === 0
                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                      : 'bg-green-600 text-white hover:bg-green-700'
                    }`}
                  title={attendance.length === 0 ? 'No data to generate report' : 'Generate Excel Report'}
                >
                  {generatingExcel ? (
                    <LoadingSpinner size="sm" />
                  ) : (
                    <DocumentArrowDownIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                  )}
                  {generatingExcel ? 'Generating Excel...' : 'Generate Excel Report'}
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Attendance List */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="relative bg-white rounded-lg shadow-sm overflow-hidden"
      >
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
            <div className="flex flex-col items-center gap-2">
              <LoadingSpinner size="md" />
              <span className="text-xs font-medium text-gray-600">Loading attendance...</span>
            </div>
          </div>
        )}
        <div className="px-3 sm:px-6 py-3 sm:py-4 border-b border-gray-200 flex items-center justify-end">
          <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1" role="tablist" aria-label="Attendance view">
            <button
              type="button"
              role="tab"
              aria-selected={summaryGroupBy === 'college'}
              onClick={() => setSummaryGroupBy('college')}
              className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                summaryGroupBy === 'college'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              College-wise
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={summaryGroupBy === 'list'}
              onClick={() => setSummaryGroupBy('list')}
              className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                summaryGroupBy === 'list'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              List
            </button>
          </div>
        </div>

        {summaryGroupBy === 'college' && (
        <div className="px-3 sm:px-6 py-4 border-b border-gray-200 bg-gray-50/70">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-1 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                College-wise Attendance Abstract
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {viewMode === 'date' ? 'Summary for the selected date' : 'Summary across the selected date range'}
              </p>
            </div>
          </div>
          {attendanceSummary.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 bg-white border border-gray-200 rounded-lg overflow-hidden">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold uppercase text-gray-500">College</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-gray-500">Students</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-gray-500">{viewMode === 'date' ? 'Present' : 'Present Days'}</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-gray-500">{viewMode === 'date' ? 'Partial' : 'Partial Days'}</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-gray-500">{viewMode === 'date' ? 'Absent' : 'Absent Days'}</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-gray-500">{viewMode === 'date' ? 'On Leave' : 'Leave Days'}</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase text-gray-500">Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {attendanceSummary.map(group => {
                    const isExpanded = !!expandedColleges[group.name];
                    const hasYears = group.years && group.years.length > 0;

                    return (
                      <React.Fragment key={group.name}>
                        <tr
                          onClick={() => hasYears && toggleCollegeExpand(group.name)}
                          className={`transition-colors ${hasYears ? 'cursor-pointer hover:bg-blue-50/50' : 'hover:bg-gray-50'} ${isExpanded ? 'bg-blue-50/30' : ''}`}
                          title={hasYears ? (isExpanded ? 'Click to collapse years' : 'Click to expand years') : undefined}
                        >
                          <td className="px-3 py-2.5 text-sm font-medium text-gray-900">
                            <div className="flex items-center gap-2">
                              {hasYears && (
                                <span className={`p-0.5 rounded text-gray-500 hover:text-blue-600 transition-transform duration-200 ${isExpanded ? 'rotate-90 text-blue-600' : ''}`}>
                                  <ChevronRightIcon className="w-4 h-4" />
                                </span>
                              )}
                              <span className={isExpanded ? 'font-semibold text-blue-900' : ''}>{group.name}</span>
                              {hasYears && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600 font-normal">
                                  {group.years.length} {group.years.length === 1 ? 'Year' : 'Years'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-sm text-right text-gray-700 font-medium">{group.studentCount}</td>
                          <td className="px-3 py-2.5 text-sm text-right text-green-700">{group.presentDays}</td>
                          <td className="px-3 py-2.5 text-sm text-right text-amber-700">{group.partialDays}</td>
                          <td className="px-3 py-2.5 text-sm text-right text-red-700">{group.absentDays}</td>
                          <td className="px-3 py-2.5 text-sm text-right text-blue-700">{group.onLeaveDays}</td>
                          <td className="px-3 py-2.5 text-sm text-right font-semibold text-gray-900">{group.attendancePercentage}%</td>
                        </tr>

                        {/* Expanded Year Rows */}
                        {isExpanded && group.years.map(year => (
                          <tr
                            key={`${group.name}-${year.name}`}
                            className="bg-gray-50/80 hover:bg-gray-100/70 border-t border-dashed border-gray-200 transition-colors"
                          >
                            <td className="pl-9 pr-3 py-2 text-xs font-medium text-gray-700">
                              <div className="flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                                <span>{year.name}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2 text-xs text-right text-gray-600">{year.studentCount}</td>
                            <td className="px-3 py-2 text-xs text-right text-green-700">{year.presentDays}</td>
                            <td className="px-3 py-2 text-xs text-right text-amber-700">{year.partialDays}</td>
                            <td className="px-3 py-2 text-xs text-right text-red-700">{year.absentDays}</td>
                            <td className="px-3 py-2 text-xs text-right text-blue-700">{year.onLeaveDays}</td>
                            <td className="px-3 py-2 text-xs text-right font-semibold text-gray-800">{year.attendancePercentage}%</td>
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-6 text-center text-sm text-gray-500">
              No attendance data to summarize for the selected filters.
            </p>
          )}
        </div>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Student
                </th>
                {viewMode === 'date' ? (
                  <>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <SunIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Morning</span>
                      <span className="sm:hidden">M</span>
                    </th>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <MoonIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Evening</span>
                      <span className="sm:hidden">E</span>
                    </th>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <StarIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Night</span>
                      <span className="sm:hidden">N</span>
                    </th>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <span className="hidden sm:inline">Marked By</span>
                      <span className="sm:hidden">By</span>
                    </th>
                    <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Notes
                    </th>
                  </>
                ) : (
                  <>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <CalendarDaysIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Total Days</span>
                      <span className="sm:hidden">Total</span>
                    </th>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <CheckIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Present Days</span>
                      <span className="sm:hidden">Present</span>
                    </th>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <ClockIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Partial Days</span>
                      <span className="sm:hidden">Partial</span>
                    </th>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <XMarkIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Absent Days</span>
                      <span className="sm:hidden">Absent</span>
                    </th>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <CalendarIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Leave Days</span>
                      <span className="sm:hidden">Leave</span>
                    </th>
                    <th className="px-2 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <ChartBarIcon className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1" />
                      <span className="hidden sm:inline">Attendance %</span>
                      <span className="sm:hidden">%</span>
                    </th>
                    <th className="px-3 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {getDisplayData().map((record, index) => {
                if (viewMode === 'date') {
                  // Single date view - show detailed records
                  const status = getAttendanceStatus(record);
                  return (
                    <motion.tr
                      key={record._id || record.student?._id || `att-${index}`}
                      initial={false}
                      className="hover:bg-gray-50"
                    >
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div>
                            <div className="text-xs sm:text-sm font-medium text-gray-900">
                              {record.student?.name || 'Unknown'}
                            </div>
                            <div className="text-xs sm:text-sm text-gray-500">
                              {record.student?.rollNumber || 'N/A'} • {getCourseName(record.student?.course)} {record.student?.year || 'N/A'} • {getBranchName(record.student?.branch)}
                            </div>
                            <div className="text-xs text-gray-400">
                              Room {record.student?.roomNumber || 'N/A'} • {record.student?.gender || 'N/A'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                        {record.morning ? (
                          <CheckIcon className="w-4 h-4 sm:w-5 sm:h-5 text-green-600 mx-auto" />
                        ) : (
                          <span className="text-gray-400 text-sm font-medium">-</span>
                        )}
                      </td>

                      <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                        {record.evening ? (
                          <CheckIcon className="w-4 h-4 sm:w-5 sm:h-5 text-green-600 mx-auto" />
                        ) : (
                          <span className="text-gray-400 text-sm font-medium">-</span>
                        )}
                      </td>

                      <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                        {record.night ? (
                          <CheckIcon className="w-4 h-4 sm:w-5 sm:h-5 text-green-600 mx-auto" />
                        ) : (
                          <span className="text-gray-400 text-sm font-medium">-</span>
                        )}
                      </td>

                      <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(status)}`}>
                          {getStatusIcon(status)}
                          <span className="ml-1 hidden sm:inline">{status}</span>
                          <span className="ml-1 sm:hidden">{status.charAt(0)}</span>
                        </span>
                      </td>

                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                        {record.markedBy?.username ? `${record.markedBy.username} (${record.markedBy.role})` : 'System'}
                      </td>

                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-500">
                        {record.notes || '-'}
                      </td>
                    </motion.tr>
                  );
                } else {
                  // Date range view - show student summaries
                  const { student, summary } = record;
                  const isExpanded = expandedStudents.has(student._id);

                  return (
                    <React.Fragment key={student._id || `student-${index}`}>
                      <motion.tr
                        key={`summary-${student._id || index}`}
                        initial={false}
                        className="hover:bg-gray-50 cursor-pointer"
                        onClick={() => toggleStudentExpansion(student._id)}
                      >
                        <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="flex-shrink-0">
                              <button className="text-gray-400 hover:text-gray-600">
                                {isExpanded ? (
                                  <svg className="w-3 h-3 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                  </svg>
                                ) : (
                                  <svg className="w-3 h-3 sm:w-4 sm:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                  </svg>
                                )}
                              </button>
                            </div>
                            <div className="ml-2 sm:ml-3">
                              <div className="text-xs sm:text-sm font-medium text-gray-900">
                                {student.name || 'Unknown'}
                              </div>
                              <div className="text-xs sm:text-sm text-gray-500">
                                {student.rollNumber || 'N/A'} • {getCourseName(student.course)} {student.year || 'N/A'} • {getBranchName(student.branch)}
                              </div>
                              <div className="text-xs text-gray-400">
                                Room {student.roomNumber || 'N/A'} • {student.gender || 'N/A'}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center text-xs sm:text-sm text-gray-900">
                          {summary.totalDays}
                        </td>

                        <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium text-green-600 bg-green-50">
                            <CheckIcon className="w-3 h-3 mr-1" />
                            {summary.presentDays}
                          </span>
                        </td>

                        <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium text-yellow-600 bg-yellow-50">
                            <ClockIcon className="w-3 h-3 mr-1" />
                            {summary.partialDays}
                          </span>
                        </td>

                        <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium text-red-600 bg-red-50">
                            <XMarkIcon className="w-3 h-3 mr-1" />
                            {summary.absentDays}
                          </span>
                        </td>

                        <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium text-blue-600 bg-blue-50">
                            <CalendarIcon className="w-3 h-3 mr-1" />
                            {summary.leaveDays || 0}
                          </span>
                        </td>

                        <td className="px-2 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getPercentageColor(summary.attendancePercentage)}`}>
                            {getPercentageIcon(summary.attendancePercentage)}
                            <span className="ml-1">{summary.attendancePercentage}%</span>
                          </span>
                        </td>

                        <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center text-xs sm:text-sm text-gray-500">
                          <button
                            className="text-blue-600 hover:text-blue-800 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleStudentExpansion(student._id);
                            }}
                          >
                            {isExpanded ? 'Hide Details' : 'Show Details'}
                          </button>
                        </td>
                      </motion.tr>

                      {/* Expanded Details */}
                      {isExpanded && (
                        <motion.tr
                          key={`details-${student._id || index}`}
                          initial={false}
                          className="bg-gray-50"
                        >
                          <td colSpan="8" className="px-3 sm:px-6 py-3 sm:py-4">
                            <div className="bg-white rounded-lg border border-gray-200 p-3 sm:p-4">
                              <h4 className="text-xs sm:text-sm font-medium text-gray-900 mb-2 sm:mb-3">Daily Attendance Details</h4>
                              <div className="overflow-x-auto">
                                <table className="min-w-full text-xs">
                                  <thead className="bg-gray-50">
                                    <tr>
                                      <th className="px-2 sm:px-3 py-1 sm:py-2 text-left">Date</th>
                                      <th className="px-1 sm:px-3 py-1 sm:py-2 text-center">M</th>
                                      <th className="px-1 sm:px-3 py-1 sm:py-2 text-center">E</th>
                                      <th className="px-1 sm:px-3 py-1 sm:py-2 text-center">N</th>
                                      <th className="px-2 sm:px-3 py-1 sm:py-2 text-center">Status</th>
                                      <th className="px-2 sm:px-3 py-1 sm:py-2 text-left">By</th>
                                      <th className="px-2 sm:px-3 py-1 sm:py-2 text-left">Notes</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-200">
                                    {record.attendanceRecords.map((attRecord, idx) => {
                                      const dayStatus = getAttendanceStatus(attRecord);
                                      return (
                                        <tr
                                          key={attRecord._id || `${record.student?._id || record.student?.rollNumber || 'student'}-${attRecord.date || idx}`}
                                          className="hover:bg-gray-50"
                                        >
                                          <td className="px-2 sm:px-3 py-1 sm:py-2 text-gray-900">
                                            {formatDate(attRecord.date)}
                                          </td>
                                          <td className="px-1 sm:px-3 py-1 sm:py-2 text-center">
                                            {attRecord.morning ? (
                                              <CheckIcon className="w-3 h-3 sm:w-4 sm:h-4 text-green-600 mx-auto" />
                                            ) : (
                                              <span className="text-gray-400 text-xs font-medium">-</span>
                                            )}
                                          </td>
                                          <td className="px-1 sm:px-3 py-1 sm:py-2 text-center">
                                            {attRecord.evening ? (
                                              <CheckIcon className="w-3 h-3 sm:w-4 sm:h-4 text-green-600 mx-auto" />
                                            ) : (
                                              <span className="text-gray-400 text-xs font-medium">-</span>
                                            )}
                                          </td>
                                          <td className="px-1 sm:px-3 py-1 sm:py-2 text-center">
                                            {attRecord.night ? (
                                              <CheckIcon className="w-3 h-3 sm:w-4 sm:h-4 text-green-600 mx-auto" />
                                            ) : (
                                              <span className="text-gray-400 text-xs font-medium">-</span>
                                            )}
                                          </td>
                                          <td className="px-2 sm:px-3 py-1 sm:py-2 text-center">
                                            <span className={`inline-flex items-center px-1 sm:px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(dayStatus)}`}>
                                              {getStatusIcon(dayStatus)}
                                              <span className="ml-1 hidden sm:inline">{dayStatus}</span>
                                              <span className="ml-1 sm:hidden">{dayStatus.charAt(0)}</span>
                                            </span>
                                          </td>
                                          <td className="px-2 sm:px-3 py-1 sm:py-2 text-gray-900">
                                            {attRecord.markedBy?.username ? `${attRecord.markedBy.username} (${attRecord.markedBy.role})` : 'System'}
                                          </td>
                                          <td className="px-2 sm:px-3 py-1 sm:py-2 text-gray-500">
                                            {attRecord.notes || '-'}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </motion.tr>
                      )}
                    </React.Fragment>
                  );
                }
              })}
            </tbody>
          </table>
        </div>

        {!loading && attendance.length === 0 && (
          <div className="text-center py-12">
            <UserGroupIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">No attendance records found for the selected criteria.</p>
          </div>
        )}
        {loading && attendance.length === 0 && (
          <div className="py-16" />
        )}
      </motion.div>
    </div>
  );
};

export default ViewAttendance; 