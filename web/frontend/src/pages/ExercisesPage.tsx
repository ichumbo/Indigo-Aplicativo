import React, { useEffect, useState } from 'react';
import {
  Library,
  Plus,
  Search,
  ExternalLink,
  Play,
  AlertCircle,
  X,
  LayoutGrid,
  List,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { Exercise } from '../types';
import { ExerciseThumb } from '../components/ui/ExerciseThumb';
import { exerciseImage } from '../workouts/exerciseMedia';
import { Modal } from '../components/common/Modal';
import { Loader } from '../components/common/Loader';
import { EmptyState } from '../components/common/EmptyState';

// Helper to get fallback images if exercise doesn't have thumbnail_url
const getExerciseImage = (ex: Exercise): string => {
  const own = exerciseImage(ex);
  if (own) return own;

  // Category based Unsplash fallback
  switch (ex.category) {
    case 'Peito':
      return 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=600';
    case 'Costas':
      return 'https://images.unsplash.com/photo-1605296867304-46d5465a13f1?w=600';
    case 'Membros Inferiores':
    case 'Glúteos':
      return 'https://images.unsplash.com/photo-1574680096145-d05b474e2155?w=600';
    case 'Braços':
      return 'https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?w=600';
    case 'Ombros':
      return 'https://images.unsplash.com/photo-1541534741688-6078c6bfb5c5?w=600';
    case 'Abs & Core':
      return 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=600';
    default:
      return 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=600';
  }
};

// Helper to extract YouTube embed URL
const getYoutubeEmbedUrl = (url?: string): string | null => {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return match && match[2].length === 11 ? `https://www.youtube.com/embed/${match[2]}?autoplay=1` : null;
};

export const ExercisesPage: React.FC = () => {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Video preview modal
  const [activeVideoExercise, setActiveVideoExercise] = useState<Exercise | null>(null);

  // New custom exercise modal
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);
  const [name, setName] = useState<string>('');
  const [category, setCategory] = useState<string>('Peito');
  const [muscleGroups, setMuscleGroups] = useState<string>('Peito, Ombros');
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [thumbnailUrl, setThumbnailUrl] = useState<string>('');
  const [instructions, setInstructions] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchExercises = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (selectedCategory !== 'Todos') params.append('category', selectedCategory);
      const res = await apiClient.get(`/exercises?${params.toString()}`);
      setExercises(res.data.exercises || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExercises();
  }, [search, selectedCategory]);

  const handleCreateExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    try {
      await apiClient.post('/exercises', {
        name,
        category,
        muscleGroups: muscleGroups.split(',').map((s) => s.trim()),
        videoUrl: videoUrl || null,
        thumbnailUrl: thumbnailUrl || null,
        instructions: instructions || null,
      });

      setIsNewModalOpen(false);
      setName('');
      setVideoUrl('');
      setThumbnailUrl('');
      setInstructions('');
      fetchExercises();
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Falha ao salvar exercício.');
    } finally {
      setSaving(false);
    }
  };

  const categories = ['Todos', 'Peito', 'Costas', 'Membros Inferiores', 'Braços', 'Ombros', 'Abs & Core'];

  const totalCount = exercises.length;
  const videosCount = exercises.filter((e) => Boolean(e.video_url)).length;
  const customCount = exercises.filter((e) => !e.is_system).length;

  return (
    <div className="ex-page">
      <div className="dc-page-head" data-tour="exercises.head">
        <div>
          <h1 className="dc-page-title">Exercícios</h1>
          <p className="dc-page-sub dc-num">
            {totalCount} no catálogo · {videosCount} com vídeo · {customCount} seus
          </p>
        </div>
        <div className="ex-head__actions">
          <div className="dc-seg" role="group" aria-label="Visualização">
            <button type="button" aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} title="Grade com fotos">
              <LayoutGrid size={14} /> Grade
            </button>
            <button type="button" aria-pressed={viewMode === 'table'} onClick={() => setViewMode('table')} title="Lista compacta">
              <List size={14} /> Lista
            </button>
          </div>
          <button type="button" className="dc-btn dc-btn--primary" onClick={() => setIsNewModalOpen(true)}>
            <Plus size={16} /> Novo exercício
          </button>
        </div>
      </div>

      <div className="ex-toolbar">
        <div className="dc-search ex-toolbar__search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar exercício"
            placeholder="Buscar por nome, grupo ou tag…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search ? (
            <button type="button" className="ex-toolbar__clear" onClick={() => setSearch('')} aria-label="Limpar busca">
              <X size={14} />
            </button>
          ) : null}
        </div>
        <div className="dc-filters" role="group" aria-label="Grupo muscular">
          {categories.map((cat) => (
            <button key={cat} type="button" className="dc-pill" aria-pressed={selectedCategory === cat} onClick={() => setSelectedCategory(cat)}>
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 60 }}>
          <Loader text="Carregando exercícios…" />
        </div>
      ) : exercises.length === 0 ? (
        <EmptyState
          icon={Library}
          title={search || selectedCategory !== 'Todos' ? 'Nada com esse filtro' : 'Catálogo vazio'}
          description={search ? `Nenhum exercício com “${search}”. Cadastre como exercício seu para usar nos treinos.` : 'Cadastre seus exercícios com foto e vídeo para usar nos treinos.'}
          actionLabel="Novo exercício"
          onAction={() => setIsNewModalOpen(true)}
        />
      ) : viewMode === 'grid' ? (
        <ul className="ex-grid">
          {exercises.map((ex) => (
            <li key={ex.id} className="ex-tile">
              <button type="button" className="ex-tile__media" onClick={() => setActiveVideoExercise(ex)} aria-label={`Ver detalhes de ${ex.name}`}>
                <ExerciseThumb name={ex.name} group={ex.category} thumbnail_url={ex.thumbnail_url} is_system={ex.is_system} />
                {ex.video_url ? (
                  <span className="ex-tile__play" aria-hidden="true">
                    <Play size={12} fill="currentColor" /> Vídeo
                  </span>
                ) : null}
              </button>
              <div className="ex-tile__body">
                <h3 className="ex-tile__name">{ex.name}</h3>
                <p className="ex-tile__meta">
                  {ex.category}
                  {!ex.is_system ? <span className="ex-tile__own"> · seu</span> : null}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        /* TABLE VIEW WITH THUMBNAILS */
        <div
          className="table-responsive-container"
          style={{
            backgroundColor: '#141414',
            border: '1px solid #222222',
            borderRadius: 'var(--radius-lg)',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, minWidth: 640 }}>
            <thead>
              <tr style={{ backgroundColor: '#181818', borderBottom: '1px solid #242424' }}>
                <th style={{ padding: '12px 16px', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  Exercício
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  Categoria
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  Grupos Musculares
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  Tags
                </th>
                <th style={{ padding: '12px 16px', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'right' }}>
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {exercises.map((ex) => {

                return (
                  <tr
                    key={ex.id}
                    style={{ borderBottom: '1px solid #1C1C1C', transition: 'background-color 0.15s ease' }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#181818')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                  >
                    <td style={{ padding: '10px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <ExerciseThumb name={ex.name} group={ex.category} thumbnail_url={ex.thumbnail_url} is_system={ex.is_system} size={44} />
                        <div>
                          <div style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{ex.name}</div>
                          <div
                            style={{
                              fontSize: 11,
                              color: 'var(--text-muted)',
                              maxWidth: 320,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {ex.description || 'Padrão biomecânico oficial.'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td style={{ padding: '10px 16px' }}>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-full)',
                          backgroundColor: '#1E1E1E',
                          color: '#FFFFFF',
                          border: '1px solid #282828',
                        }}
                      >
                        {ex.category}
                      </span>
                    </td>

                    <td style={{ padding: '10px 16px', color: 'var(--text-secondary)' }}>
                      {(ex.muscle_groups || []).join(', ') || ex.category}
                    </td>

                    <td style={{ padding: '10px 16px' }}>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {(ex.tags || []).slice(0, 2).map((t) => (
                          <span
                            key={t}
                            style={{
                              fontSize: 10,
                              color: 'var(--text-muted)',
                              backgroundColor: '#1A1A1A',
                              padding: '2px 6px',
                              borderRadius: 'var(--radius-xs)',
                            }}
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td style={{ padding: '10px 16px', textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => setActiveVideoExercise(ex)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '6px 12px',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: '#242424',
                          border: '1px solid #333333',
                          color: '#FFFFFF',
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Play size={12} color="var(--primary)" fill="currentColor" />
                        <span>Ver Vídeo</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Demonstração Técnica & Vídeo */}
      <Modal
        isOpen={Boolean(activeVideoExercise)}
        onClose={() => setActiveVideoExercise(null)}
        title={activeVideoExercise?.name || 'Demonstração Técnica'}
        maxWidth={640}
      >
        {activeVideoExercise && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Embedded Video or Video Banner */}
            {getYoutubeEmbedUrl(activeVideoExercise.video_url) ? (
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  paddingBottom: '56.25%',
                  backgroundColor: '#000',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: '1px solid #282828',
                }}
              >
                <iframe
                  src={getYoutubeEmbedUrl(activeVideoExercise.video_url)!}
                  title={activeVideoExercise.name}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    border: 'none',
                  }}
                />
              </div>
            ) : (
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 240,
                  backgroundColor: '#000',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: '1px solid #282828',
                }}
              >
                <img
                  src={getExerciseImage(activeVideoExercise)}
                  alt={activeVideoExercise.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>
            )}

            {/* Exercise Execution Details */}
            <div
              style={{
                backgroundColor: '#181818',
                border: '1px solid #262626',
                borderRadius: 'var(--radius-md)',
                padding: '14px 16px',
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: 0.4 }}>
                Instruções de Execução e Padrão Biomecânico
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-primary)', marginTop: 6, lineHeight: 1.5 }}>
                {activeVideoExercise.instructions || activeVideoExercise.description || 'Posicione-se adequadamente no aparelho/banco, mantenha a postura estável e realize o movimento com cadência controlada na fase excêntrica.'}
              </p>
            </div>

            {activeVideoExercise.video_url && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <a
                  href={activeVideoExercise.video_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    color: 'var(--text-muted)',
                    fontSize: 12,
                    textDecoration: 'none',
                  }}
                >
                  <ExternalLink size={13} />
                  <span>Abrir no YouTube em nova aba</span>
                </a>

                <button
                  type="button"
                  onClick={() => setActiveVideoExercise(null)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: '#242424',
                    border: '1px solid #333',
                    color: '#FFFFFF',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Fechar
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal: Novo Exercício Personalizado (Minimalist Form) */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Cadastrar Exercício Personalizado"
        maxWidth={540}
      >
        {formError && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: 'var(--radius-md)',
              color: '#F87171',
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            <AlertCircle size={16} />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleCreateExercise}>
          <div className="form-group">
            <label className="form-label">Nome do Exercício *</label>
            <input
              type="text"
              className="form-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Supino Reto com Halteres e Pegada Neutra"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Grupo Muscular Principal *</label>
              <select
                className="form-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="Peito">Peito</option>
                <option value="Costas">Costas</option>
                <option value="Membros Inferiores">Membros Inferiores</option>
                <option value="Braços">Braços</option>
                <option value="Ombros">Ombros</option>
                <option value="Abs & Core">Abs & Core</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Grupos Secundários</label>
              <input
                type="text"
                className="form-input"
                value={muscleGroups}
                onChange={(e) => setMuscleGroups(e.target.value)}
                placeholder="Ex: Ombros, Tríceps"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Link do Vídeo (YouTube)</label>
            <input
              type="url"
              className="form-input"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
            />
          </div>

          <div className="form-group">
            <label className="form-label">URL da Imagem / Foto do Exercício (Opcional)</label>
            <input
              type="url"
              className="form-input"
              value={thumbnailUrl}
              onChange={(e) => setThumbnailUrl(e.target.value)}
              placeholder="https://images.unsplash.com/..."
            />
          </div>

          <div className="form-group">
            <label className="form-label">Passo a Passo / Instruções Técnicas</label>
            <textarea
              className="form-textarea"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Descreva posicionamento, padrão de respiração e pontos de atenção..."
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <button
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="btn btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: '8px 18px',
                fontSize: 13,
                fontWeight: 800,
                borderRadius: 'var(--radius-md)',
                backgroundColor: '#D90000',
                color: '#FFFFFF',
                border: 'none',
                cursor: saving ? 'not-allowed' : 'pointer',
              }}
            >
              {saving ? 'Cadastrando...' : 'Salvar Exercício'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
