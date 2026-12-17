import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../services/apiClient.ts';
import type { DirectoryStudentItem } from '../types/crest.ts';
import {
  AnimatedBanner,
  AnimatedCounter,
  EASE_OUT_EXPO,
  RevealBlock,
  TopAccentLine,
} from '../components/motion/MotionPrimitives.tsx';

export function DirectoryPage() {
  const { academicYears } = useAuth();
  const [students, setStudents] = useState<DirectoryStudentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [grade, setGrade] = useState('');
  const [section, setSection] = useState('');
  const [house, setHouse] = useState('');
  const [yearId, setYearId] = useState('');

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (grade) qs.set('grade', grade);
      if (section) qs.set('section', section);
      if (house) qs.set('house', house);
      if (yearId) qs.set('academic_year_id', yearId);

      const data = await apiRequest<{ items: DirectoryStudentItem[] }>(
        `/directory/students?${qs.toString()}`
      );
      setStudents(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student directory.');
    } finally {
      setLoading(false);
    }
  }, [search, grade, section, house, yearId]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const resetFilters = () => {
    setSearch('');
    setGrade('');
    setSection('');
    setHouse('');
    setYearId('');
  };

  const hasFilters = Boolean(search || grade || section || house || yearId);
  const filterKey = `${search}-${grade}-${section}-${house}-${yearId}`;

  return (
    <div className="space-y-6">
      <RevealBlock direction="up" distance={14}>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18191F] tracking-tight">
          Directory
        </h1>
      </RevealBlock>

      {/* Search & Cohort Filter Bar */}
      <RevealBlock delay={0.05} direction="up" distance={12}>
        <section className="crest-box p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <label htmlFor="dir-search" className="sr-only">
                Search students
              </label>
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="dir-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, roll number, focus..."
                className="w-full h-9 pl-9 pr-3 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
              />
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by grade"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
              >
                <option value="">All Grades</option>
                <option value="Grade 9">Grade 9</option>
                <option value="Grade 10">Grade 10</option>
                <option value="Grade 11">Grade 11</option>
                <option value="Grade 12">Grade 12</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by section"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="w-full h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
              >
                <option value="">All Sections</option>
                <option value="A">Section A</option>
                <option value="B">Section B</option>
                <option value="C">Section C</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by house"
                value={house}
                onChange={(e) => setHouse(e.target.value)}
                className="w-full h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
              >
                <option value="">All Houses</option>
                <option value="Orion House">Orion House</option>
                <option value="Polaris House">Polaris House</option>
                <option value="Cygnus House">Cygnus House</option>
                <option value="Vega House">Vega House</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter verified count by academic year"
                value={yearId}
                onChange={(e) => setYearId(e.target.value)}
                className="w-full h-9 px-2.5 text-sm border border-[#CFD5E0] rounded-[3px] bg-white text-[#18191F]"
              >
                <option value="">All Academic Years</option>
                {academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    AY {y.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <AnimatePresence>
            {hasFilters && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                className="flex justify-end overflow-hidden"
              >
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-[#2E3FD1] hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </RevealBlock>

      <AnimatedBanner
        show={Boolean(error)}
        role="alert"
        className="p-3.5 rounded-[3px] border border-[#B42318]/30 bg-[#FEF3F2] text-sm text-[#B42318]"
      >
        {error}
      </AnimatedBanner>

      {/* High-Density Student Directory Table */}
      <RevealBlock delay={0.1} direction="up" distance={16}>
        <section className="crest-box overflow-hidden">
          <TopAccentLine delay={0.14} />
          <div className="px-6 py-3.5 bg-[#F8F9FB] border-b border-[#E5E8EE] flex items-center justify-between">
            <h2 className="font-sans text-sm font-semibold text-[#18191F]">Enrolled Students</h2>
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              <AnimatedCounter value={students.length} />{' '}
              {students.length === 1 ? 'student' : 'students'}
            </span>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              <div className="h-11 rounded-[3px] crest-shimmer" />
              <div className="h-11 rounded-[3px] crest-shimmer" />
              <div className="h-11 rounded-[3px] crest-shimmer" />
              <div className="h-11 rounded-[3px] crest-shimmer" />
            </div>
          ) : students.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="p-10 text-center text-sm text-slate-500"
            >
              No students matched the selected cohort filters.
            </motion.div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E8EE] bg-[#F8F9FB] text-xs font-semibold text-slate-600">
                    <th className="py-3 px-6">Roll No</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Grade & Section</th>
                    <th className="py-3 px-4">House</th>
                    <th className="py-3 px-4">Academic Focus</th>
                    <th className="py-3 px-4 text-right">Verified Count</th>
                    <th className="py-3 px-6 text-right">Portfolio</th>
                  </tr>
                </thead>
                <tbody key={filterKey} className="divide-y divide-[#E5E8EE] text-sm">
                  {students.map((s, idx) => (
                    <motion.tr
                      key={s.userId}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.3,
                        delay: Math.min(idx * 0.035, 0.35),
                        ease: EASE_OUT_EXPO,
                      }}
                      className="group hover:bg-[#F5F7FF]/70 transition-colors"
                    >
                      <td className="py-3 px-6 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {s.rollNumber}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#18191F]">{s.fullName}</p>
                        <p className="text-xs text-slate-500">{s.email}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {s.grade} · Section {s.section}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {s.house || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-[240px] truncate">
                        {s.academicFocus || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-semibold text-[#18191F] tabular-nums">
                        {s.verifiedCount}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <Link
                          to={`/portfolio/${s.userId}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2E3FD1] hover:underline"
                        >
                          View Portfolio
                          <ArrowRight
                            className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1"
                            aria-hidden="true"
                          />
                        </Link>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </RevealBlock>
    </div>
  );
}
