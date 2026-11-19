import React from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import { Activity, CheckCircle2, TrendingUp, Users, MapPin, AlertTriangle } from 'lucide-react';

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
  Title
);

export default function AnalyticsView({ reports = [] }) {
  const total = reports.length;
  const menunggu = reports.filter((r) => r.status === 'menunggu').length;
  const diproses = reports.filter((r) => r.status === 'diproses').length;
  const selesai = reports.filter((r) => r.status === 'selesai').length;

  const berat = reports.filter((r) => r.severity === 'berat').length;
  const sedang = reports.filter((r) => r.severity === 'sedang').length;
  const ringan = reports.filter((r) => r.severity === 'ringan').length;

  const resolutionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;
  const totalUpvotes = reports.reduce((acc, r) => acc + (r.report_count || 1), 0);
  const avgUpvotes = total > 0 ? (totalUpvotes / total).toFixed(1) : 0;

  // Doughnut Chart: Distribusi Keparahan (Clean Pastel)
  const doughnutData = {
    labels: ['Berat (Kritis)', 'Sedang', 'Ringan'],
    datasets: [
      {
        data: [berat, sedang, ringan],
        backgroundColor: ['#BE123C', '#D97706', '#597D20'],
        borderColor: ['#FFFFFF', '#FFFFFF', '#FFFFFF'],
        borderWidth: 2,
      },
    ],
  };

  // Bar Chart: Status Workflow (Muted Enterprise)
  const barData = {
    labels: ['Menunggu Konfirmasi', 'Sedang Diproses PUPR', 'Selesai Diperbaiki'],
    datasets: [
      {
        label: 'Jumlah Titik',
        data: [menunggu, diproses, selesai],
        backgroundColor: ['#D97706', '#2563EB', '#15803D'],
        borderRadius: 8,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          color: '#4B5563',
          font: { family: 'Plus Jakarta Sans', size: 12, weight: 600 },
        },
      },
    },
    scales: {
      x: {
        ticks: { color: '#6B7280', font: { family: 'Plus Jakarta Sans' } },
        grid: { color: '#F1F3F5' },
      },
      y: {
        ticks: { color: '#6B7280', font: { family: 'Plus Jakarta Sans' }, precision: 0 },
        grid: { color: '#F1F3F5' },
      },
    },
  };

  return (
    <div className="dashboard-content-pad" style={{ padding: '24px 28px', height: '100%', overflowY: 'auto', boxSizing: 'border-box' }}>
      {/* Metric Cards Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
          marginBottom: '20px',
        }}
      >
        <div className="bento-card" style={{ padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#6B7280' }}>Total Laporan Masuk</span>
            <Activity size={18} color="#597D20" />
          </div>
          <div style={{ fontSize: '32px', fontWeight: '800', color: '#111827' }}>{total}</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>Akumulasi titik kerusakan terdata</div>
        </div>

        <div className="bento-card" style={{ padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#6B7280' }}>Tingkat Penyelesaian</span>
            <CheckCircle2 size={18} color="#15803D" />
          </div>
          <div style={{ fontSize: '32px', fontWeight: '800', color: '#15803D' }}>{resolutionRate}%</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>{selesai} dari {total} perbaikan selesai</div>
        </div>

        <div className="bento-card" style={{ padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#6B7280' }}>Keterlibatan Warga</span>
            <Users size={18} color="#2563EB" />
          </div>
          <div style={{ fontSize: '32px', fontWeight: '800', color: '#2563EB' }}>{totalUpvotes}</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>Rata-rata {avgUpvotes} laporan per titik</div>
        </div>

        <div className="bento-card" style={{ padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#6B7280' }}>Titik Kritis (Berat)</span>
            <AlertTriangle size={18} color="#BE123C" />
          </div>
          <div style={{ fontSize: '32px', fontWeight: '800', color: '#BE123C' }}>{berat}</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280', marginTop: '4px' }}>Butuh penanganan prioritas tinggi</div>
        </div>
      </div>

      {/* Charts Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '20px', marginBottom: '20px' }}>
        {/* Doughnut Chart */}
        <div className="bento-card" style={{ padding: '22px', minHeight: '340px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#111827', marginBottom: '16px' }}>
            Distribusi Tingkat Kerusakan Jalan
          </h3>
          <div style={{ position: 'relative', height: '240px' }}>
            {total > 0 ? (
              <Doughnut
                data={doughnutData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      position: 'bottom',
                      labels: { color: '#4B5563', font: { family: 'Plus Jakarta Sans', size: 12, weight: 600 } },
                    },
                  },
                }}
              />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#9CA3AF' }}>
                Belum ada data laporan
              </div>
            )}
          </div>
        </div>

        {/* Bar Chart */}
        <div className="bento-card" style={{ padding: '22px', minHeight: '340px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#111827', marginBottom: '16px' }}>
            Status Alur Penanganan Insiden
          </h3>
          <div style={{ position: 'relative', height: '240px' }}>
            {total > 0 ? (
              <Bar data={barData} options={chartOptions} />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#9CA3AF' }}>
                Belum ada data laporan
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
