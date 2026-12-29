import {el,box,button,paragraph} from './paper.js';

// Included in the bundle, so someone playing from a single file can
// retrieve every original attribution and licence without a network.
function save(){
  const a=document.createElement('a');
  const url=URL.createObjectURL(new Blob([__SUMIWARI_NOTICES__],{type:'text/plain;charset=utf-8'}));
  a.href=url;a.download='Sumiwari credits and licences.txt';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function imprint(){
  const entry=(title,text)=>el('section',{},el('h3',{},title),paragraph(text));
  return box('imprint',
    entry('The turn','The warrior’s pivot uses motion from the Open Motion Project at ACCAD, The Ohio State University. We adapted the timing and footwork under CC BY 3.0.'),
    entry('The courtyard','Grab3D made the stone garden lantern, released under CC0. The temple, armour and weapons use original Blender work and models from Tripo and Meshy.'),
    entry('Ink and sound','The illustrations use OpenAI image tools. The music and effects use ElevenLabs. The typefaces are Cormorant Garamond, Dela Gothic One and Zen Kaku Gothic New.'),
    entry('The simulation','Three.js draws the world. Rapier moves the pieces. The game also uses fflate. The full credits include the original notices and details of the changes.'),
    button('Save credits and licences',save,'ink-button',{'data-save-credits':''}));
}

