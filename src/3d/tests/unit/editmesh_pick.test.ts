// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { App, app, setApp } from '../../src/app/app';
import { newMeshData, newObject, startupDocument } from '../../src/data/defaults';
import type { MeshData } from '../../src/data/types';
import { selectPick } from '../../src/editors/view3d/select';
import type { View3D } from '../../src/editors/view3d/view3d';
import { grid, startupCube } from '../../src/mesh/primitives';
import { facesInRegion, pickFace, type PickContext } from '../../src/modes/editmesh/pick';
import '../../src/modes/editmesh/select';
import { selectedFaceSet } from '../../src/modes/editmesh/selset';
import { NavCamera, type ViewName } from '../../src/render/navcam';

function pickView(me: MeshData, axis: ViewName, xray = false) {
  const nav = new NavCamera();
  nav.resize(600, 600);
  nav.pivot.set(0, 0, 0);
  nav.distance = 5;
  nav.setAxisView(axis);
  nav.update();
  const world = new Matrix4();
  const v = nav as unknown as View3D;
  const context: PickContext = {
    v,
    me,
    ob: newObject('Mesh', 'MESH', me.id),
    world,
    inv: world.clone().invert(),
    xray,
  };
  return { nav, context };
}

describe('edit-mode face picking', () => {
  it('selects the visible startup cube face from each axis with X-Ray disabled', () => {
    const me = newMeshData('Cube', startupCube());
    const expected: [ViewName, number][] = [
      ['TOP', 0],
      ['FRONT', 1],
      ['LEFT', 2],
      ['BOTTOM', 3],
      ['RIGHT', 4],
      ['BACK', 5],
    ];
    const picked = expected.map(([axis]) => {
      const { context } = pickView(me, axis);
      return pickFace(context, 300, 300)?.face;
    });
    expect(picked).toEqual(expected.map(([, face]) => face));
  });

  it('selects the top face through the viewport click handler', () => {
    setApp(new App(startupDocument()));
    app.doc.mode = 'EDIT';
    app.doc.scene.tool_settings.mesh_select_mode = [false, false, true];
    const me = app.doc.meshes[app.activeObject!.data!];
    me.select_vert = new Uint8Array(me.positions.length / 3);
    const { nav } = pickView(me, 'TOP');
    const view = {
      project: nav.project.bind(nav),
      ray: nav.ray.bind(nav),
      shading: { type: 'SOLID', show_xray: false },
    } as unknown as View3D;
    selectPick(view, 300, 300, { deselectAll: true });
    expect([...selectedFaceSet(me)]).toEqual([0]);
  });

  it('matches triangle hits to their original polygons after the BVH divides a grid', () => {
    const me = newMeshData('Grid', grid(4, 4));
    const { nav, context } = pickView(me, 'TOP');
    const actual = [];
    for (let face = 0; face < 16; face++) {
      const center = new Vector3();
      for (let k = me.offsets[face]; k < me.offsets[face + 1]; k++) {
        center.add(new Vector3().fromArray(me.positions, me.indices[k] * 3));
      }
      center.multiplyScalar(0.25);
      const { x, y } = nav.project(center);
      actual.push(pickFace(context, x, y)?.face);
      expect(pickFace({ ...context, xray: true }, x, y)?.face).toBe(face);
    }
    expect(actual).toEqual(Array.from({ length: 16 }, (_, i) => i));
    expect(facesInRegion(context, { kind: 'box', x0: 0, y0: 0, x1: 600, y1: 600 })).toEqual(Array.from({ length: 16 }, (_, i) => i));
  });
});
