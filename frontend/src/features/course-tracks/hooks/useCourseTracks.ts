"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/lib/errors";
import {
  fetchAdminTracks,
  createAdminTrack,
  updateAdminTrack,
  deleteAdminTrack,
  updateAdminTrackCourses,
  fetchJobTypes,
  type AdminLearningTrackItem,
  type JobType,
} from "@/lib/api";
import type {
  TrackModalState,
  TrackCoursesModalState,
} from "@/features/admin-masters";

export interface UseCourseTracksOptions {
  enabled: boolean;
  onTracksChanged?: () => void | Promise<void>;
}

const INITIAL_TRACK_MODAL: TrackModalState = {
  open: false,
  mode: "create",
  title: "",
  description: "",
  icon_name: "code",
  target_job_type_id: "",
  sort_order: 0,
  is_published: true,
};

const INITIAL_COURSES_MODAL: TrackCoursesModalState = {
  open: false,
  track: null,
  selectedCourseIds: [],
};

export function useCourseTracks({
  enabled,
  onTracksChanged,
}: UseCourseTracksOptions) {
  const { showToast } = useToast();

  const [tracks, setTracks] = useState<AdminLearningTrackItem[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingTrackId, setTogglingTrackId] = useState<number | null>(null);

  const [trackModal, setTrackModal] = useState<TrackModalState>(INITIAL_TRACK_MODAL);
  const [trackCoursesModal, setTrackCoursesModal] =
    useState<TrackCoursesModalState>(INITIAL_COURSES_MODAL);

  const [deleteTarget, setDeleteTarget] =
    useState<AdminLearningTrackItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTracks = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const [tracksData, jtData] = await Promise.all([
        fetchAdminTracks(),
        fetchJobTypes(),
      ]);
      setTracks(tracksData);
      setJobTypes(jtData);
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "ラーニングトラックの取得に失敗しました"),
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [enabled, showToast]);

  const reloadTracksOnly = useCallback(async () => {
    const tracksData = await fetchAdminTracks();
    setTracks(tracksData);
    if (onTracksChanged) {
      await onTracksChanged();
    }
  }, [onTracksChanged]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (!cancelled) setLoading(true);
        return Promise.all([fetchAdminTracks(), fetchJobTypes()]);
      })
      .then(([tracksData, jtData]) => {
        if (cancelled) return;
        setTracks(tracksData);
        setJobTypes(jtData);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          showToast(
            getErrorMessage(err, "ラーニングトラックの取得に失敗しました"),
            "error"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, showToast]);

  const unpublishedCount = useMemo(
    () => tracks.filter((t) => !t.is_published).length,
    [tracks]
  );

  const openCreateTrack = useCallback(() => {
    setTrackModal({
      open: true,
      mode: "create",
      title: "",
      description: "",
      icon_name: "code",
      target_job_type_id: "",
      sort_order: tracks.length + 1,
      is_published: true,
    });
  }, [tracks.length]);

  const openEditTrack = useCallback((track: AdminLearningTrackItem) => {
    setTrackModal({
      open: true,
      mode: "edit",
      id: track.id,
      title: track.title,
      description: track.description || "",
      icon_name: track.icon_name || "code",
      target_job_type_id: track.target_job_type_id
        ? String(track.target_job_type_id)
        : "",
      sort_order: track.sort_order,
      is_published: track.is_published,
    });
  }, []);

  const closeTrackModal = useCallback(() => {
    setTrackModal((prev) => ({ ...prev, open: false }));
  }, []);

  const handleSaveTrack = useCallback(async () => {
    const trimmed = trackModal.title.trim();
    if (!trimmed) {
      showToast("トラック名を入力してください", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: trimmed,
        description: trackModal.description.trim() || null,
        icon_name: trackModal.icon_name || "code",
        target_job_type_id: trackModal.target_job_type_id
          ? Number(trackModal.target_job_type_id)
          : null,
        sort_order: Number(trackModal.sort_order) || 0,
        is_published: trackModal.is_published,
      };
      if (trackModal.mode === "create") {
        await createAdminTrack(payload);
        showToast(`ラーニングトラック「${trimmed}」を作成しました`, "success");
      } else if (trackModal.id) {
        await updateAdminTrack(trackModal.id, payload);
        showToast(`ラーニングトラック「${trimmed}」を更新しました`, "success");
      }
      setTrackModal((prev) => ({ ...prev, open: false }));
      await reloadTracksOnly();
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "ラーニングトラックの保存に失敗しました"),
        "error"
      );
    } finally {
      setSaving(false);
    }
  }, [trackModal, showToast, reloadTracksOnly]);

  const handleTogglePublish = useCallback(
    async (track: AdminLearningTrackItem) => {
      const nextPublished = !track.is_published;
      setTogglingTrackId(track.id);
      try {
        await updateAdminTrack(track.id, { is_published: nextPublished });
        showToast(
          nextPublished
            ? `ラーニングトラック「${track.title}」を公開しました`
            : `ラーニングトラック「${track.title}」を非公開にしました`,
          "success"
        );
        await reloadTracksOnly();
      } catch (err: unknown) {
        showToast(
          getErrorMessage(err, "公開状態の切り替えに失敗しました"),
          "error"
        );
      } finally {
        setTogglingTrackId(null);
      }
    },
    [showToast, reloadTracksOnly]
  );

  const openTrackCoursesModal = useCallback((track: AdminLearningTrackItem) => {
    const orderedIds = [...track.courses]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((c) => c.course_id);
    setTrackCoursesModal({
      open: true,
      track,
      selectedCourseIds: orderedIds,
    });
  }, []);

  const closeTrackCoursesModal = useCallback(() => {
    setTrackCoursesModal(INITIAL_COURSES_MODAL);
  }, []);

  const handleSaveTrackCourses = useCallback(async () => {
    if (!trackCoursesModal.track) return;
    setSaving(true);
    try {
      await updateAdminTrackCourses(
        trackCoursesModal.track.id,
        trackCoursesModal.selectedCourseIds
      );
      showToast(
        `「${trackCoursesModal.track.title}」の配下コース編成を保存しました`,
        "success"
      );
      setTrackCoursesModal(INITIAL_COURSES_MODAL);
      await reloadTracksOnly();
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "配下コース編成の保存に失敗しました"),
        "error"
      );
    } finally {
      setSaving(false);
    }
  }, [trackCoursesModal, showToast, reloadTracksOnly]);

  const requestDeleteTrack = useCallback((track: AdminLearningTrackItem) => {
    setDeleteTarget(track);
  }, []);

  const cancelDeleteTrack = useCallback(() => {
    setDeleteTarget(null);
  }, []);

  const confirmDeleteTrack = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminTrack(deleteTarget.id);
      showToast(
        `ラーニングトラック「${deleteTarget.title}」を削除しました`,
        "success"
      );
      setDeleteTarget(null);
      await reloadTracksOnly();
    } catch (err: unknown) {
      showToast(
        getErrorMessage(err, "ラーニングトラックの削除に失敗しました"),
        "error"
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }, [deleteTarget, showToast, reloadTracksOnly]);

  return {
    tracks,
    jobTypes,
    unpublishedCount,
    loading,
    saving,
    togglingTrackId,
    trackModal,
    setTrackModal,
    trackCoursesModal,
    setTrackCoursesModal,
    deleteTarget,
    deleting,
    loadTracks,
    openCreateTrack,
    openEditTrack,
    closeTrackModal,
    handleSaveTrack,
    handleTogglePublish,
    openTrackCoursesModal,
    closeTrackCoursesModal,
    handleSaveTrackCourses,
    requestDeleteTrack,
    cancelDeleteTrack,
    confirmDeleteTrack,
  };
}

export type CourseTracksViewModel = ReturnType<typeof useCourseTracks>;
