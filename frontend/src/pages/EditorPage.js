import { useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useProject } from "@/store/ProjectContext";
import { Toolbar } from "@/components/editor/Toolbar";
import { LeftSidebar } from "@/components/editor/LeftSidebar";
import { RightSidebar } from "@/components/editor/RightSidebar";
import { BottomPanel } from "@/components/editor/BottomPanel";
import { LadderCanvas } from "@/components/editor/LadderCanvas";
import { UnsavedChangesGuard } from "@/components/editor/UnsavedChangesGuard";
import { runScan } from "@/lib/simulationEngine";

export default function EditorPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { state, dispatch, simIntervalRef } = useProject();
  const { currentProject, simMode, simState, prevSimPower } = state;
  const rungPowerRef = useRef({});

  // Open project on mount
  useEffect(() => {
    if (projectId && (!currentProject || currentProject.id !== projectId)) {
      dispatch({ type: "OPEN_PROJECT", payload: projectId });
    }
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Redirect if no project found
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!currentProject) {
        const proj = state.projects.find((p) => p.id === projectId);
        if (!proj) navigate("/");
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [currentProject, projectId, state.projects, navigate]);

  // Simulation loop
  const runSimStep = useCallback(() => {
    if (!currentProject) return;
    const { newState, rungPower, newPrevPower } = runScan(
      currentProject.rungs,
      simState,
      prevSimPower
    );
    dispatch({ type: "SET_SIM_STATE", payload: newState });
    dispatch({ type: "SET_PREV_SIM_POWER", payload: newPrevPower });
    rungPowerRef.current = rungPower;
  }, [currentProject, simState, prevSimPower, dispatch]);

  useEffect(() => {
    if (simMode === "running") {
      simIntervalRef.current = setInterval(runSimStep, 200);
    } else {
      if (simIntervalRef.current) {
        clearInterval(simIntervalRef.current);
        simIntervalRef.current = null;
      }
    }
    return () => {
      if (simIntervalRef.current) {
        clearInterval(simIntervalRef.current);
        simIntervalRef.current = null;
      }
    };
  }, [simMode, runSimStep, simIntervalRef]);

  // Step mode
  const handleStep = useCallback(() => {
    runSimStep();
    dispatch({ type: "ADD_CONSOLE_MSG", payload: { type: "info", text: "Step executed." } });
  }, [runSimStep, dispatch]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "Delete" || e.key === "Backspace") {
        if (state.selectedElementId && currentProject) {
          for (const rung of currentProject.rungs) {
            for (const [key, el] of Object.entries(rung.cells || {})) {
              if (el.id === state.selectedElementId) {
                dispatch({ type: "REMOVE_ELEMENT", payload: { rungId: rung.id, cellKey: key } });
                return;
              }
            }
          }
        }
      }
      if (e.key === "Escape") {
        dispatch({ type: "SELECT_TOOL", payload: null });
        dispatch({ type: "SELECT_ELEMENT", payload: null });
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [state.selectedElementId, currentProject, dispatch]);

  if (!currentProject) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <p className="text-sm text-gray-400 font-heading">Loading project...</p>
      </div>
    );
  }

  return (
    <div className="editor-layout" data-testid="editor-page">
      <UnsavedChangesGuard />
      <Toolbar onStep={handleStep} />
      <LeftSidebar />
      <LadderCanvas rungPower={rungPowerRef.current} />
      <RightSidebar />
      <BottomPanel />
    </div>
  );
}
