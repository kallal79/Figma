import './styles/main.css';
import { FilmExperience } from './film/FilmExperience.js';

const container = document.getElementById('webgl-container');
const experience = new FilmExperience(container);

// Expose instance on window for automated verification & director debugging
window.__THE_LAST_THOUGHT__ = experience;

