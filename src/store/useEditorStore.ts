import {useCallback, useEffect, useRef, useState} from 'react';
import {
  AspectRatio,
  Clip,
  EditorPreferences,
  ExportFps,
  ExportResolution,
  MediaItem,
  Project,
  ProjectSummary,
  SubtitleStyle,
  Track,
  TrackType,
} from '../types/editor';
import {
  computeProjectDuration,
  deleteMediaBlob,
  deleteProjectFromLocal,
  getLastActiveProjectId,
  loadMediaBlob,
  loadPreferences,
  loadProjectFromLocal,
  loadProjectIndex,
  savePreferences,
  saveProjectToLocal,
} from '../services/storage';

export function createDefaultTracks(): Track[] {
  return [
    {id: 'track_sub_1', name: 'Subtitles', type: 'subtitle', locked: false, muted: false, visible: true, height: 42},
    {id: 'track_txt_1', name: 'Text & Titles', type: 'text', locked: false, muted: false, visible: true, height: 46},
    {id: 'track_vid_2', name: 'Overlay V2', type: 'overlay', locked: false, muted: false, visible: true, height: 56},
    {id: 'track_vid_1', name: 'Video V1', type: 'video', locked: false, muted: false, visible: true, height: 64},
    {id: 'track_aud_1', name: 'Audio A1', type: 'audio', locked: false, muted: false, visible: true, height: 52},
    {id: 'track_aud_2', name: 'Music A2', type: 'audio', locked: false, muted: false, visible: true, height: 52},
  ];
}

export function createNewProject(
  name = 'Untitled Studio Project',
  aspectRatio: AspectRatio = '16:9',
  fps: ExportFps = 30,
  resolution: ExportResolution = '1080p',
  projectType: Project['projectType'] = 'Manual Video'
): Project {
  const now = Date.now();
  return {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    projectType,
    aspectRatio,
    fps,
    resolution,
    tracks: createDefaultTracks(),
    clips: [],
    media: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createClipDefaults(
  partial: Partial<Clip> & Pick<Clip, 'trackId' | 'type' | 'name' | 'startTime' | 'duration'>
): Clip {
  return {
    id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    sourceStart: 0,
    sourceDuration: partial.duration,
    x: 0,
    y: partial.type === 'subtitle' ? 34 : 0,
    scale: 1,
    rotation: 0,
    flipH: false,
    flipV: false,
    cropTop: 0,
    cropRight: 0,
    cropBottom: 0,
    cropLeft: 0,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    opacity: 100,
    filterPreset: 'none',
    speed: 1,
    reversed: false,
    volume: 100,
    fadeIn: 0,
    fadeOut: 0,
    transitionIn: 'none',
    transitionInDuration: 0.5,
    transitionOut: 'none',
    transitionOutDuration: 0.5,
    ...partial,
  };
}

const MAX_HISTORY = 50;

export function useEditorStore() {
  const [project, setProject] = useState<Project>(() => createNewProject());
  const [projectIndex, setProjectIndex] = useState<ProjectSummary[]>(() => loadProjectIndex());
  const [preferences, setPreferencesState] = useState<EditorPreferences>(() => loadPreferences());
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [zoomPxPerSec, setZoomPxPerSec] = useState<number>(48);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [mediaObjectUrls, setMediaObjectUrls] = useState<Record<string, string>>({});

  const pastRef = useRef<Project[]>([]);
  const futureRef = useRef<Project[]>([]);
  const [historyCounts, setHistoryCounts] = useState({undo: 0, redo: 0});
  const urlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    urlsRef.current = mediaObjectUrls;
  }, [mediaObjectUrls]);

  const hydrateMediaUrls = useCallback(async (mediaList: MediaItem[]) => {
    const nextUrls: Record<string, string> = {};
    for (const item of mediaList) {
      if (urlsRef.current[item.id]) {
        nextUrls[item.id] = urlsRef.current[item.id];
      } else {
        const blob = await loadMediaBlob(item.id).catch(() => null);
        if (blob) {
          nextUrls[item.id] = URL.createObjectURL(blob);
        }
      }
    }
    setMediaObjectUrls(nextUrls);
  }, []);

  // Restore last active project on startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      const lastId = getLastActiveProjectId();
      if (lastId) {
        const loaded = await loadProjectFromLocal(lastId);
        if (loaded && mounted) {
          setProject(loaded);
          await hydrateMediaUrls(loaded.media);
          setLastSavedAt(loaded.updatedAt);
          return;
        }
      }
      // Save initial project cleanly if index is empty
      const index = loadProjectIndex();
      if (index.length > 0 && mounted) {
        const first = await loadProjectFromLocal(index[0].id);
        if (first && mounted) {
          setProject(first);
          await hydrateMediaUrls(first.media);
          setLastSavedAt(first.updatedAt);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [hydrateMediaUrls]);

  const syncHistoryCounts = () => {
    setHistoryCounts({undo: pastRef.current.length, redo: futureRef.current.length});
  };

  const commitProjectChange = useCallback((updater: (prev: Project) => Project, recordHistory = true) => {
    setProject((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      if (recordHistory) {
        pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), prev];
        futureRef.current = [];
        syncHistoryCounts();
      }
      return {...next, updatedAt: Date.now()};
    });
  }, []);

  const undo = useCallback(() => {
    if (pastRef.current.length === 0) return;
    const previous = pastRef.current[pastRef.current.length - 1];
    pastRef.current = pastRef.current.slice(0, -1);
    setProject((curr) => {
      futureRef.current = [curr, ...futureRef.current.slice(0, MAX_HISTORY - 1)];
      return previous;
    });
    syncHistoryCounts();
  }, []);

  const redo = useCallback(() => {
    if (futureRef.current.length === 0) return;
    const next = futureRef.current[0];
    futureRef.current = futureRef.current.slice(1);
    setProject((curr) => {
      pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), curr];
      return next;
    });
    syncHistoryCounts();
  }, []);

  const saveNow = useCallback(async (targetProject?: Project) => {
    const proj = targetProject || project;
    setIsSaving(true);
    try {
      await saveProjectToLocal(proj);
      setProjectIndex(loadProjectIndex());
      setLastSavedAt(Date.now());
    } finally {
      setIsSaving(false);
    }
  }, [project]);

  // Autosave loop
  useEffect(() => {
    if (!preferences.autosaveEnabled) return;
    const interval = window.setInterval(() => {
      saveProjectToLocal(project)
        .then(() => {
          setProjectIndex(loadProjectIndex());
          setLastSavedAt(Date.now());
        })
        .catch(() => {});
    }, Math.max(5, preferences.autosaveIntervalSec) * 1000);
    return () => window.clearInterval(interval);
  }, [project, preferences.autosaveEnabled, preferences.autosaveIntervalSec]);

  const updatePreferences = useCallback((patch: Partial<EditorPreferences>) => {
    setPreferencesState((prev) => {
      const next = {...prev, ...patch};
      savePreferences(next);
      return next;
    });
  }, []);

  const createAndOpenProject = useCallback(
    async (
      name: string,
      aspectRatio: AspectRatio = '16:9',
      projectType: Project['projectType'] = 'Manual Video'
    ) => {
      const fresh = createNewProject(
        name || 'Untitled Studio Project',
        aspectRatio,
        30,
        '1080p',
        projectType
      );
      pastRef.current = [];
      futureRef.current = [];
      syncHistoryCounts();
      setSelectedClipId(null);
      setPlayhead(0);
      setIsPlaying(false);
      setProject(fresh);
      setMediaObjectUrls({});
      await saveNow(fresh);
      return fresh;
    },
    [saveNow]
  );

  const openProject = useCallback(
    async (projectId: string) => {
      const loaded = await loadProjectFromLocal(projectId);
      if (!loaded) return false;
      pastRef.current = [];
      futureRef.current = [];
      syncHistoryCounts();
      setSelectedClipId(null);
      setPlayhead(0);
      setIsPlaying(false);
      setProject(loaded);
      await hydrateMediaUrls(loaded.media);
      setLastSavedAt(loaded.updatedAt);
      return true;
    },
    [hydrateMediaUrls]
  );

  const loadExternalProject = useCallback(
    async (external: Project) => {
      pastRef.current = [];
      futureRef.current = [];
      syncHistoryCounts();
      setSelectedClipId(null);
      setPlayhead(0);
      setIsPlaying(false);
      setProject(external);
      await saveProjectToLocal(external);
      setProjectIndex(loadProjectIndex());
      await hydrateMediaUrls(external.media);
      setLastSavedAt(external.updatedAt);
    },
    [hydrateMediaUrls]
  );

  const duplicateProject = useCallback(
    async (projectId: string) => {
      const source = projectId === project.id ? project : await loadProjectFromLocal(projectId);
      if (!source) return;
      const now = Date.now();
      const copy: Project = {
        ...JSON.parse(JSON.stringify(source)),
        id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
        name: `${source.name} (Copy)`,
        createdAt: now,
        updatedAt: now,
      };
      await saveProjectToLocal(copy);
      setProjectIndex(loadProjectIndex());
    },
    [project]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      await deleteProjectFromLocal(projectId);
      const updatedIndex = loadProjectIndex();
      setProjectIndex(updatedIndex);
      if (project.id === projectId) {
        if (updatedIndex.length > 0) {
          await openProject(updatedIndex[0].id);
        } else {
          await createAndOpenProject('Untitled Studio Project', '16:9');
        }
      }
    },
    [project.id, openProject, createAndOpenProject]
  );

  const registerMediaItem = useCallback(
    (item: MediaItem, blob: Blob) => {
      const url = URL.createObjectURL(blob);
      setMediaObjectUrls((prev) => ({...prev, [item.id]: url}));
      commitProjectChange((prev) => ({
        ...prev,
        media: [item, ...prev.media],
      }));
    },
    [commitProjectChange]
  );

  const removeMediaItem = useCallback(
    async (mediaId: string) => {
      if (mediaObjectUrls[mediaId]) {
        URL.revokeObjectURL(mediaObjectUrls[mediaId]);
      }
      setMediaObjectUrls((prev) => {
        const next = {...prev};
        delete next[mediaId];
        return next;
      });
      await deleteMediaBlob(mediaId).catch(() => {});
      commitProjectChange((prev) => ({
        ...prev,
        media: prev.media.filter((m) => m.id !== mediaId),
        clips: prev.clips.filter((c) => c.mediaId !== mediaId),
      }));
    },
    [mediaObjectUrls, commitProjectChange]
  );

  const findTargetTrackId = useCallback((tracks: Track[], clipType: Clip['type'], preferredTrackId?: string): string => {
    if (preferredTrackId && tracks.some((t) => t.id === preferredTrackId && !t.locked)) {
      return preferredTrackId;
    }
    const desiredTrackTypes: Record<Clip['type'], TrackType[]> = {
      video: ['video', 'overlay'],
      image: ['overlay', 'video'],
      audio: ['audio'],
      text: ['text'],
      subtitle: ['subtitle', 'text'],
    };
    const candidates = desiredTrackTypes[clipType];
    for (const tt of candidates) {
      const found = tracks.find((t) => t.type === tt && !t.locked);
      if (found) return found.id;
    }
    return tracks[0]?.id || 'track_vid_1';
  }, []);

  const addMediaToTimeline = useCallback(
    (item: MediaItem, startTime?: number, preferredTrackId?: string) => {
      let createdId = '';
      commitProjectChange((prev) => {
        const clipType: Clip['type'] = item.type === 'audio' ? 'audio' : item.type === 'image' ? 'image' : 'video';
        const trackId = findTargetTrackId(prev.tracks, clipType, preferredTrackId);
        const trackClips = prev.clips.filter((c) => c.trackId === trackId);
        const trackEnd = trackClips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
        const start = startTime !== undefined ? Math.max(0, startTime) : trackEnd;
        const duration = item.type === 'image' ? 5 : Math.max(0.5, item.duration || 5);

        const newClip = createClipDefaults({
          trackId,
          type: clipType,
          mediaId: item.id,
          name: item.name,
          startTime: start,
          duration,
          sourceStart: 0,
          sourceDuration: duration,
        });
        createdId = newClip.id;
        return {
          ...prev,
          clips: [...prev.clips, newClip],
        };
      });
      if (createdId) setSelectedClipId(createdId);
    },
    [commitProjectChange, findTargetTrackId]
  );

  const addTextOrSubtitleClip = useCallback(
    (
      options: {
        kind: 'text' | 'subtitle';
        text: string;
        startTime?: number;
        duration?: number;
        fontFamily?: string;
        fontSize?: number;
        textColor?: string;
        backgroundColor?: string;
        backgroundOpacity?: number;
        bold?: boolean;
        italic?: boolean;
        y?: number;
        subtitleStyle?: SubtitleStyle;
      }
    ) => {
      let createdId = '';
      commitProjectChange((prev) => {
        const trackId = findTargetTrackId(prev.tracks, options.kind);
        const start = options.startTime !== undefined ? Math.max(0, options.startTime) : playhead;
        const duration = options.duration || (options.kind === 'subtitle' ? 3 : 4);
        const clip = createClipDefaults({
          trackId,
          type: options.kind,
          name: options.text.slice(0, 28) || (options.kind === 'subtitle' ? 'Subtitle' : 'Title Text'),
          startTime: start,
          duration,
          text: options.text,
          fontFamily: options.fontFamily || 'Plus Jakarta Sans',
          fontSize: options.fontSize || (options.kind === 'subtitle' ? 42 : 68),
          textColor: options.textColor || '#FFFFFF',
          backgroundColor: options.backgroundColor || '#0B0D12',
          backgroundOpacity: options.backgroundOpacity ?? (options.kind === 'subtitle' ? 0.72 : 0),
          textAlign: 'center',
          bold: options.bold ?? (options.kind === 'text'),
          italic: options.italic ?? false,
          y: options.y ?? (options.kind === 'subtitle' ? 34 : 0),
          textAnimation: options.kind === 'text' ? 'fade' : 'none',
          subtitleStyle: options.subtitleStyle || 'clean',
        });
        createdId = clip.id;
        return {...prev, clips: [...prev.clips, clip]};
      });
      if (createdId) setSelectedClipId(createdId);
    },
    [commitProjectChange, findTargetTrackId, playhead]
  );

  const updateClip = useCallback(
    (clipId: string, patch: Partial<Clip>, recordHistory = true) => {
      commitProjectChange((prev) => {
        const target = prev.clips.find((c) => c.id === clipId);
        if (!target) return prev;
        const track = prev.tracks.find((t) => t.id === target.trackId);
        if (track?.locked) return prev;

        // If speed changes on a video/audio clip, adjust timeline duration proportionally
        const updatedPatch = {...patch};
        if (patch.speed && patch.speed !== target.speed && (target.type === 'video' || target.type === 'audio')) {
          const baseSourceLen = target.duration * target.speed;
          updatedPatch.duration = Math.max(0.25, baseSourceLen / patch.speed);
        }

        return {
          ...prev,
          clips: prev.clips.map((c) => (c.id === clipId ? {...c, ...updatedPatch} : c)),
        };
      }, recordHistory);
    },
    [commitProjectChange]
  );

  const deleteClip = useCallback(
    (clipId: string) => {
      commitProjectChange((prev) => {
        const target = prev.clips.find((c) => c.id === clipId);
        if (!target) return prev;
        const track = prev.tracks.find((t) => t.id === target.trackId);
        if (track?.locked) return prev;
        return {
          ...prev,
          clips: prev.clips.filter((c) => c.id !== clipId),
        };
      });
      setSelectedClipId((curr) => (curr === clipId ? null : curr));
    },
    [commitProjectChange]
  );

  const splitClipAtTime = useCallback(
    (clipId: string, splitTime: number) => {
      let secondClipId = '';
      commitProjectChange((prev) => {
        const target = prev.clips.find((c) => c.id === clipId);
        if (!target) return prev;
        const track = prev.tracks.find((t) => t.id === target.trackId);
        if (track?.locked) return prev;

        const offset = splitTime - target.startTime;
        if (offset <= 0.15 || offset >= target.duration - 0.15) {
          return prev;
        }

        const firstHalf: Clip = {
          ...target,
          duration: offset,
          transitionOut: 'none',
        };
        const secondHalf: Clip = {
          ...target,
          id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          startTime: splitTime,
          duration: target.duration - offset,
          sourceStart:
            target.type === 'video' || target.type === 'audio'
              ? target.sourceStart + offset * target.speed
              : target.sourceStart,
          transitionIn: 'none',
        };
        secondClipId = secondHalf.id;
        return {
          ...prev,
          clips: prev.clips.flatMap((c) => (c.id === clipId ? [firstHalf, secondHalf] : [c])),
        };
      });
      if (secondClipId) setSelectedClipId(secondClipId);
    },
    [commitProjectChange]
  );

  const duplicateClip = useCallback(
    (clipId: string) => {
      let dupId = '';
      commitProjectChange((prev) => {
        const target = prev.clips.find((c) => c.id === clipId);
        if (!target) return prev;
        const copy: Clip = {
          ...target,
          id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          startTime: target.startTime + target.duration + 0.1,
        };
        dupId = copy.id;
        return {...prev, clips: [...prev.clips, copy]};
      });
      if (dupId) setSelectedClipId(dupId);
    },
    [commitProjectChange]
  );

  const addTrack = useCallback(
    (type: TrackType) => {
      commitProjectChange((prev) => {
        const count = prev.tracks.filter((t) => t.type === type).length + 1;
        const labels: Record<TrackType, string> = {
          video: `Video V${count}`,
          overlay: `Overlay V${count}`,
          audio: `Audio A${count}`,
          text: `Text T${count}`,
          subtitle: `Subtitles S${count}`,
        };
        const newTrack: Track = {
          id: `track_${type}_${Date.now()}`,
          name: labels[type],
          type,
          locked: false,
          muted: false,
          visible: true,
          height: type === 'video' ? 64 : type === 'audio' ? 52 : 46,
        };
        const nextTracks =
          type === 'audio' ? [...prev.tracks, newTrack] : [newTrack, ...prev.tracks];
        return {...prev, tracks: nextTracks};
      });
    },
    [commitProjectChange]
  );

  const toggleTrackFlag = useCallback(
    (trackId: string, flag: 'locked' | 'muted' | 'visible') => {
      commitProjectChange((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => (t.id === trackId ? {...t, [flag]: !t[flag]} : t)),
      }));
    },
    [commitProjectChange]
  );

  const updateProjectMeta = useCallback(
    (patch: Partial<Pick<Project, 'name' | 'aspectRatio' | 'fps' | 'resolution'>>) => {
      commitProjectChange((prev) => ({...prev, ...patch}));
    },
    [commitProjectChange]
  );

  const projectDuration = Math.max(10, computeProjectDuration(project));
  const selectedClip = project.clips.find((c) => c.id === selectedClipId) || null;

  return {
    project,
    projectIndex,
    preferences,
    updatePreferences,
    selectedClipId,
    setSelectedClipId,
    selectedClip,
    playhead,
    setPlayhead,
    isPlaying,
    setIsPlaying,
    zoomPxPerSec,
    setZoomPxPerSec,
    lastSavedAt,
    isSaving,
    mediaObjectUrls,
    projectDuration,
    canUndo: historyCounts.undo > 0,
    canRedo: historyCounts.redo > 0,
    undo,
    redo,
    saveNow,
    createAndOpenProject,
    openProject,
    loadExternalProject,
    duplicateProject,
    deleteProject,
    registerMediaItem,
    removeMediaItem,
    addMediaToTimeline,
    addTextOrSubtitleClip,
    updateClip,
    deleteClip,
    splitClipAtTime,
    duplicateClip,
    addTrack,
    toggleTrackFlag,
    updateProjectMeta,
    commitProjectChange,
  };
}
