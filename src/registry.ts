import type {Params} from './model';
export type ToolId=Params['tool'];
export type Category='Generative Design'|'Typography'|'Image Processing'|'Motion'|'Simulation'|'3D'|'Experimental';
export type ToolInfo={id:ToolId;name:string;description:string;category:Category;tags:Category[];preview:string;capabilities:string[]};
const item=(id:ToolId,name:string,description:string,category:Category,tags:Category[]=[],capabilities=['SVG','PNG']):ToolInfo=>({id,name,description,category,tags,preview:`${import.meta.env.BASE_URL}previews/${id.toLowerCase()}.${id==='CHROMA'?'png':'svg'}`,capabilities});
export const tools:ToolInfo[]=[
 item('FORM','Form','Shape, repeat, and transform geometry.','Generative Design',['Motion']),
 item('WAVE','Wave','Find patterns in oscillation and interference.','Generative Design',['Motion']),
 item('TYPE','Type','Set words in rhythmic motion.','Typography',['Motion']),
 item('GRID','Grid','Build geometric fields and arrangements.','Generative Design'),
 item('FLOW','Flow','Trace particles through vector fields.','Generative Design',['Motion','Simulation']),
 item('DITHER','Dither','Reduce images to expressive patterns.','Image Processing'),
 item('HALFTONE','Halftone','Turn tone into dots, lines, and screens.','Image Processing'),
 item('DISTORT','Distort','Displace and reshape an image.','Image Processing'),
 item('CHROMA','Chroma','Build a stack of GPU image effects.','Image Processing',[],['PNG','WebGL2']),
 item('FRACTAL','Fractal','Explore shapes in the complex plane.','Generative Design',['Experimental']),
 item('SWARM','Swarm','Observe a flock in motion.','Simulation',['Motion']),
 item('VORONOI','Voronoi','Divide space into living cells.','Generative Design',['Motion']),
 item('LIQUID','Liquid','Sculpt organic metaball contours.','Simulation',['Motion']),
 item('REACTION','Reaction','Grow patterns from chemical equations.','Simulation',['Experimental'])];
export const categories=['All Tools','Generative Design','Typography','Image Processing','Motion','Simulation','3D','Experimental'] as const;
export function routeFor(id:ToolId){return `${import.meta.env.BASE_URL}#/tools/${id.toLowerCase()}`}

export const toolHelp:Record<ToolId,string>={
 FORM:'Choose a construction, then adjust symmetry, layers and contour amplitude. Orbit mode repeats individual shapes.',
 WAVE:'Choose a mathematical function. Frequency controls cycles; amplitude controls their height or radius.',
 TYPE:'Arrange repeated editable text in a stack, around a circle or on a wave. SVG text uses a system font.',
 GRID:'Set the lattice and cell count. Field frequency and strength modulate the size and rotation of each motif.',
 FLOW:'Particles are integrated through the selected field. Step size and trail length control their paths.',
 DITHER:'Import an image or use the example. Threshold sets the luminance cutoff; the algorithm controls how pixels are distributed.',
 HALFTONE:'Convert local image luminance into dots, lines or diamonds. Screen density changes spacing and contrast changes size variation.',
 DISTORT:'Warp a local image with wave, radial or swirl mapping. Strength changes the displacement.',
 CHROMA:'Add effects and use the arrows to reorder them. Each pass has its own amount, opacity and enable control; PNG export requires WebGL2.',
 FRACTAL:'Choose a set and adjust zoom, center and iteration count. Julia angle changes its complex parameter.',
 SWARM:'Boids respond to neighbors through separation, alignment and cohesion. Seeking deterministically replays the simulation.',
 VORONOI:'Change the number of seeded sites and style. Inset contours divide each cell into nested shapes.',
 LIQUID:'Metaball sources form a scalar field. Source radius, contour levels and movement shape its outlines; this is not a fluid simulation.',
 REACTION:'Gray–Scott equations evolve from seeded concentrations. Feed and kill rates and the step count control the result.'
};
