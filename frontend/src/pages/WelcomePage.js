import { useNavigate } from "react-router-dom";
import { useProject } from "@/store/ProjectContext";
import { Plus, Upload, Trash2, FolderOpen, Cpu } from "lucide-react";
import { toast } from "sonner";

export default function WelcomePage() {
  const navigate = useNavigate();
  const { state, dispatch } = useProject();
  const { projects } = state;

  const handleNewProject = () => {
    dispatch({ type: "CREATE_PROJECT", payload: "Untitled Project" });
    const latest = [...state.projects].pop();
    // We need the newly created project - it'll be the last one after dispatch
    // Use a timeout to navigate after state updates
    setTimeout(() => {
      const stored = JSON.parse(localStorage.getItem("plcduino_projects") || "[]");
      const newest = stored[stored.length - 1];
      if (newest) navigate(`/editor/${newest.id}`);
    }, 50);
  };

  const handleOpenProject = (id) => {
    dispatch({ type: "OPEN_PROJECT", payload: id });
    navigate(`/editor/${id}`);
  };

  const handleDeleteProject = (e, id) => {
    e.stopPropagation();
    dispatch({ type: "DELETE_PROJECT", payload: id });
    toast.success("Project deleted");
  };

  const handleImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const proj = JSON.parse(ev.target.result);
          if (!proj.rungs) throw new Error("Invalid project file");
          dispatch({ type: "IMPORT_PROJECT", payload: proj });
          toast.success(`Imported: ${proj.name}`);
          setTimeout(() => {
            const stored = JSON.parse(localStorage.getItem("plcduino_projects") || "[]");
            const newest = stored[stored.length - 1];
            if (newest) navigate(`/editor/${newest.id}`);
          }, 50);
        } catch {
          toast.error("Invalid project file");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  return (
    <div className="welcome-container" data-testid="welcome-page">
      <div className="welcome-header">
        <div className="flex items-center gap-3">
          <Cpu size={32} className="text-green-600" strokeWidth={2} />
          <div>
            <h1 className="welcome-logo" data-testid="app-logo">
              PLC<span>Duino</span>
            </h1>
            <p className="text-xs text-gray-500 font-heading tracking-wide">
              PLC Ladder Editor for Arduino
            </p>
          </div>
        </div>
      </div>

      <div className="mb-6">
        <h2 className="font-heading font-semibold text-sm text-gray-500 uppercase tracking-wider mb-4">
          Projects
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {/* New Project Card */}
          <div
            className="project-card project-card-new"
            onClick={handleNewProject}
            data-testid="new-project-card"
          >
            <Plus size={28} className="mb-2" />
            <span className="text-sm font-medium font-heading">New Project</span>
          </div>

          {/* Import Card */}
          <div
            className="project-card project-card-new"
            onClick={handleImport}
            data-testid="import-project-card"
          >
            <Upload size={28} className="mb-2" />
            <span className="text-sm font-medium font-heading">Import JSON</span>
          </div>

          {/* Existing Projects */}
          {projects.map((proj) => (
            <div
              key={proj.id}
              className="project-card"
              onClick={() => handleOpenProject(proj.id)}
              data-testid={`project-card-${proj.id}`}
            >
              <div className="flex items-start justify-between mb-2">
                <FolderOpen size={18} className="text-blue-500 mt-0.5" />
                <button
                  onClick={(e) => handleDeleteProject(e, proj.id)}
                  className="text-gray-400 hover:text-red-500 p-1"
                  data-testid={`delete-project-${proj.id}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <h3 className="font-heading font-semibold text-sm text-gray-800 mb-1">
                {proj.name}
              </h3>
              <p className="text-xs text-gray-400">
                {proj.rungs?.length || 0} rungs
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {new Date(proj.updatedAt).toLocaleDateString()}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-10 p-4 border border-dashed border-gray-300 bg-white max-w-lg">
        <h3 className="font-heading font-semibold text-xs uppercase text-gray-400 mb-2">
          Quick Start Guide
        </h3>
        <ul className="text-xs text-gray-500 space-y-1.5">
          <li>1. Create a new project or import an existing one</li>
          <li>2. Select an instruction from the toolbox (NO, NC, Coil, etc.)</li>
          <li>3. Click on the ladder canvas to place elements on rungs</li>
          <li>4. Edit addresses directly (X0, Y0, M0, T0, C0)</li>
          <li>5. Run the simulator to test your logic</li>
          <li>6. Preview generated Arduino code</li>
        </ul>
        <div className="mt-3 flex gap-2 flex-wrap">
          <span className="inline-block px-2 py-0.5 text-xs font-mono bg-gray-100 border text-gray-600">X0-X13</span>
          <span className="inline-block px-2 py-0.5 text-xs font-mono bg-gray-100 border text-gray-600">Y0-Y13</span>
          <span className="inline-block px-2 py-0.5 text-xs font-mono bg-gray-100 border text-gray-600">M0-M255</span>
          <span className="inline-block px-2 py-0.5 text-xs font-mono bg-gray-100 border text-gray-600">T0-T31</span>
          <span className="inline-block px-2 py-0.5 text-xs font-mono bg-gray-100 border text-gray-600">C0-C31</span>
        </div>
      </div>
    </div>
  );
}
