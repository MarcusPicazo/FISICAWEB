import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { ref, uploadString, getBytes } from 'firebase/storage';

let env: RulesTestEnvironment;
const ADMIN = { email: 'marcuspicazo@outlook.com', email_verified: true };

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-biblioteca',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'files/pub'), { title: 'Artículo', visibility: 'public', trashed: false, storagePath: 'files/pub/v/2/a.pdf', thumbPath: 'files/pub/thumb.jpg' });
    await setDoc(doc(db, 'files/priv'), { title: 'Libro', visibility: 'private', trashed: false, storagePath: 'files/priv/v/1/b.pdf' });
    await setDoc(doc(db, 'files/pubTrash'), { title: 'x', visibility: 'public', trashed: true });
    const st = ctx.storage();
    await uploadString(ref(st, 'files/pub/v/2/a.pdf'), 'pdf');
    await uploadString(ref(st, 'files/pub/thumb.jpg'), 'jpg');
    await uploadString(ref(st, 'files/priv/v/1/b.pdf'), 'pdf');
    await uploadString(ref(st, 'files/pub/v/1/a.pdf'), 'old');
  });
});

const anon = () => env.unauthenticatedContext();
const admin = () => env.authenticatedContext('marcus-uid', ADMIN);
const intruder = () => env.authenticatedContext('otro', { email: 'otro@gmail.com', email_verified: true });
const fakeAdmin = () => env.authenticatedContext('falso', { email: 'marcuspicazo@outlook.com', email_verified: false });

describe('Firestore', () => {
  it('sin sesión ve públicos', () => assertSucceeds(getDoc(doc(anon().firestore(), 'files/pub'))));
  it('sin sesión NO ve privados', () => assertFails(getDoc(doc(anon().firestore(), 'files/priv'))));
  it('sin sesión NO ve públicos en papelera', () => assertFails(getDoc(doc(anon().firestore(), 'files/pubTrash'))));
  it('otro usuario NO ve privados', () => assertFails(getDoc(doc(intruder().firestore(), 'files/priv'))));
  it('admin ve privados', () => assertSucceeds(getDoc(doc(admin().firestore(), 'files/priv'))));
  it('admin crea/edita/borra', async () => {
    const db = admin().firestore();
    await assertSucceeds(setDoc(doc(db, 'files/n'), { title: 'n', visibility: 'private', trashed: false }));
    await assertSucceeds(updateDoc(doc(db, 'files/n'), { title: 'renombrado', folderId: 'otra' }));
    await assertSucceeds(deleteDoc(doc(db, 'files/n')));
  });
  it('visibilidad inválida rechazada', () =>
    assertFails(setDoc(doc(admin().firestore(), 'files/z'), { visibility: 'todos', trashed: false })));
  it('otro usuario NO escribe', () =>
    assertFails(setDoc(doc(intruder().firestore(), 'files/x'), { visibility: 'public', trashed: false })));
  it('correo sin verificar NO escribe', () =>
    assertFails(setDoc(doc(fakeAdmin().firestore(), 'files/x'), { visibility: 'public', trashed: false })));
  it('carpetas: lectura pública, escritura solo admin', async () => {
    await assertSucceeds(getDoc(doc(anon().firestore(), 'folders/f')));
    await assertFails(setDoc(doc(anon().firestore(), 'folders/f'), { name: 'x' }));
    await assertSucceeds(setDoc(doc(admin().firestore(), 'folders/f'), { name: 'x' }));
  });
  it('estado de lectura solo del propio admin', async () => {
    await assertSucceeds(setDoc(doc(admin().firestore(), 'users/marcus-uid/progress/pub'), { page: 3 }));
    await assertFails(getDoc(doc(intruder().firestore(), 'users/marcus-uid/progress/pub')));
  });
});

describe('Storage', () => {
  it('sin sesión descarga público', () => assertSucceeds(getBytes(ref(anon().storage(), 'files/pub/v/2/a.pdf'))));
  it('sin sesión NO descarga privado', () => assertFails(getBytes(ref(anon().storage(), 'files/priv/v/1/b.pdf'))));
  it('sin sesión NO descarga versiones antiguas', () =>
    assertFails(getBytes(ref(anon().storage(), 'files/pub/v/1/a.pdf'))));
  it('sin sesión descarga miniatura pública', () => assertSucceeds(getBytes(ref(anon().storage(), 'files/pub/thumb.jpg'))));
  it('admin descarga privado', () => assertSucceeds(getBytes(ref(admin().storage(), 'files/priv/v/1/b.pdf'))));
  it('admin sube', () => assertSucceeds(uploadString(ref(admin().storage(), 'files/nuevo/c.pdf'), 'x')));
  it('otro usuario NO sube', () => assertFails(uploadString(ref(intruder().storage(), 'files/nuevo/c.pdf'), 'x')));
});
