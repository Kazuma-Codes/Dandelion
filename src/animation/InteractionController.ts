import * as THREE from 'three';

export interface PointerState {
  active: boolean;
  ndc: THREE.Vector2;
  ray: THREE.Ray;
  world: THREE.Vector3;
  prevWorld: THREE.Vector3;
  velocity: THREE.Vector3;
  smoothWorld: THREE.Vector3;
  isTouching: boolean;
  downTime: number;
}

export class InteractionController {
  public readonly pointer: PointerState = {
    active: false,
    ndc: new THREE.Vector2(0, 0),
    ray: new THREE.Ray(),
    world: new THREE.Vector3(0, -100, 0),
    prevWorld: new THREE.Vector3(0, -100, 0),
    velocity: new THREE.Vector3(),
    smoothWorld: new THREE.Vector3(0, -100, 0),
    isTouching: false,
    downTime: 0,
  };

  private readonly raycaster = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.45);
  private readonly hitPoint = new THREE.Vector3();
  private readonly domElement: HTMLElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly onTapCallback: (worldPoint: THREE.Vector3, ray: THREE.Ray, ndc: THREE.Vector2) => void;

  private pointerDownPos = new THREE.Vector2();

  constructor(
    domElement: HTMLElement,
    camera: THREE.PerspectiveCamera,
    onTap: (worldPoint: THREE.Vector3, ray: THREE.Ray, ndc: THREE.Vector2) => void
  ) {
    this.domElement = domElement;
    this.camera = camera;
    this.onTapCallback = onTap;

    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointerleave', this.handlePointerLeave, { passive: true });
  }

  private updateNDC(clientX: number, clientY: number): void {
    const rect = this.domElement.getBoundingClientRect();
    this.pointer.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    this.updateNDC(e.clientX, e.clientY);
    this.pointer.active = true;
    this.pointer.isTouching = e.pointerType === 'touch';
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.updateNDC(e.clientX, e.clientY);
    this.pointer.active = true;
    this.pointer.isTouching = e.pointerType === 'touch';
    this.pointer.downTime = performance.now();
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    const elapsed = performance.now() - this.pointer.downTime;
    if (dist < 16 && elapsed < 420) {
      const target = e.target as HTMLElement | null;
      if (target && (target.closest('button') || target.closest('input') || target.closest('[data-ui]'))) {
        return;
      }
      this.updateNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointer.ndc, this.camera);
      this.pointer.ray.copy(this.raycaster.ray);
      if (!this.raycaster.ray.intersectPlane(this.plane, this.hitPoint)) {
        // Fallback point along ray in front of camera if aiming high into the sky
        this.raycaster.ray.at(5.5, this.hitPoint);
      }
      this.onTapCallback(this.hitPoint.clone(), this.pointer.ray.clone(), this.pointer.ndc.clone());
    }
  };

  private handlePointerLeave = (): void => {
    this.pointer.active = false;
  };

  public update(delta: number): void {
    const p = this.pointer;
    if (p.active) {
      this.raycaster.setFromCamera(p.ndc, this.camera);
      p.ray.copy(this.raycaster.ray);
      if (this.raycaster.ray.intersectPlane(this.plane, this.hitPoint)) {
        p.prevWorld.copy(p.world);
        p.world.copy(this.hitPoint);
        if (delta > 0.0001 && p.prevWorld.y > -50) {
          p.velocity.subVectors(p.world, p.prevWorld).divideScalar(delta);
          p.velocity.clampLength(0, 14);
        }
        if (p.smoothWorld.y < -50) p.smoothWorld.copy(p.world);
        else p.smoothWorld.lerp(p.world, 1 - Math.exp(-10 * delta));
      } else {
        this.raycaster.ray.at(5.5, this.hitPoint);
        p.prevWorld.copy(p.world);
        p.world.copy(this.hitPoint);
      }
    } else {
      p.velocity.multiplyScalar(0.9);
    }
  }

  public dispose(): void {
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointerleave', this.handlePointerLeave);
  }
}
