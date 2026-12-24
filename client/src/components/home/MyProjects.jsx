import { Link } from 'react-router-dom';
import ProjectRow from '../projects/ProjectRow';

const LIMIT = 4;

/** The projects this person is on, for a Home screen. Null means they did not load. */
export default function MyProjects({ projects }) {
  return (
    <section className="ws-section overflow-hidden" aria-labelledby="my-projects">
      <div className="flex items-baseline justify-between border-b border-line px-4 py-3.5 sm:px-5">
        <h2 id="my-projects" className="text-sm font-semibold text-fg">My projects</h2>
        <Link to="/projects" className="text-xs font-medium text-fg-3 hover:text-fg">See all</Link>
      </div>
      {projects === null ? <p className="px-5 py-4 text-sm text-fg-3" role="alert">Projects did not load.</p> : projects.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-fg-3">Projects appear here once you are added to one.</p>
      ) : (
        <ul className="divide-y divide-line">
          {projects.slice(0, LIMIT).map((project) => <ProjectRow key={project.id} project={project} />)}
        </ul>
      )}
    </section>
  );
}
