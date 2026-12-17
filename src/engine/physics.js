// Physics wrapper around cannon-es.
// Static world (ground, walls, furniture) + dynamic bodies (player, rubble).
import * as CANNON from 'cannon-es';

export class PhysicsWorld {
  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -22, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.defaultContactMaterial.friction = 0.0;
    this.world.defaultContactMaterial.restitution = 0.0;

    this.groundMaterial = new CANNON.Material('ground');
    this.playerMaterial = new CANNON.Material('player');
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.groundMaterial, this.playerMaterial, {
        friction: 0.0,
        restitution: 0.0,
      })
    );

    // Ground: a huge static BOX instead of a CANNON.Plane.
    // Rationale: Plane.calculateWorldAABB() in cannon-es can produce a stale/
    // zero AABB which makes broadphase aabbQuery() drop the body from raycasts
    // (isGrounded() then randomly fails). Boxes get correct AABBs.
    const ground = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(500, 1, 500)),
      position: new CANNON.Vec3(0, -1, 0), // top face at y = 0
      material: this.groundMaterial,
    });
    this.world.addBody(ground);
    this.groundBody = ground;

    this._pairs = []; // { mesh, body }
    this._pendingRubble = [];
  }

  /** Static axis-aligned box (walls, furniture). Returns the body. */
  addStaticBox(halfExtents, position, quaternion = null) {
    const body = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(halfExtents.x, halfExtents.y, halfExtents.z)),
      position: new CANNON.Vec3(position.x, position.y, position.z),
      material: this.groundMaterial,
    });
    if (quaternion) {
      body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    }
    this.world.addBody(body);
    return body;
  }

  addDynamicBox(halfExtents, position, mass = 2, quaternion = null) {
    const body = new CANNON.Body({
      mass,
      shape: new CANNON.Box(new CANNON.Vec3(halfExtents.x, halfExtents.y, halfExtents.z)),
      position: new CANNON.Vec3(position.x, position.y, position.z),
      material: this.groundMaterial,
      linearDamping: 0.05,
      angularDamping: 0.2,
    });
    if (quaternion) {
      body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    }
    this.world.addBody(body);
    return body;
  }

  /** Player collider: sphere rolling at leg height. */
  addPlayer(position) {
    const body = new CANNON.Body({
      mass: 70,
      shape: new CANNON.Sphere(0.42),
      position: new CANNON.Vec3(position.x, position.y, position.z),
      material: this.playerMaterial,
      linearDamping: 0.0,
      fixedRotation: true,
      allowSleep: false,
    });
    this.world.addBody(body);
    this.playerBody = body;
    return body;
  }

  removeBody(body) {
    if (body) this.world.removeBody(body);
  }

  /** Spawn a short-lived dynamic fragment (demolition rubble). */
  spawnRubble(position, size = 0.18) {
    const body = this.addDynamicBox(
      { x: size, y: size, z: size },
      position,
      1.5
    );
    body.velocity.set(
      (Math.random() - 0.5) * 3,
      2 + Math.random() * 2,
      (Math.random() - 0.5) * 3
    );
    body.angularVelocity.set(
      (Math.random() - 0.5) * 8,
      (Math.random() - 0.5) * 8,
      (Math.random() - 0.5) * 8
    );
    this._pendingRubble.push({ body, ttl: 8 });
    return body;
  }

  /** True if the player sphere currently touches static geometry below. */
  isGrounded() {
    const p = this.playerBody;
    if (!p) return false;
    const from = p.position.clone();
    const to = new CANNON.Vec3(p.position.x, p.position.y - 0.5, p.position.z);
    const result = new CANNON.RaycastResult();
    this.world.raycastClosest(from, to, { skipBackfaces: true }, result);
    return result.hasHit;
  }

  step(dt) {
    // Expire rubble bodies.
    for (let i = this._pendingRubble.length - 1; i >= 0; i--) {
      const r = this._pendingRubble[i];
      r.ttl -= dt;
      if (r.ttl <= 0 || r.body.position.y < -8) {
        this.world.removeBody(r.body);
        this._pendingRubble.splice(i, 1);
      }
    }
    this.world.step(1 / 60, dt, 3);
  }

  /** Raycast helper used by interaction tools. Returns { point, normal, distance } or null. */
  raycast(from, to) {
    const result = new CANNON.RaycastResult();
    result.reset();
    this.world.raycastClosest(from, to, { skipBackfaces: true }, result);
    if (!result.hasHit) return null;
    return {
      point: { x: result.hitPointWorld.x, y: result.hitPointWorld.y, z: result.hitPointWorld.z },
      normal: {
        x: result.hitNormalWorld.x,
        y: result.hitNormalWorld.y,
        z: result.hitNormalWorld.z,
      },
      distance: from.distanceTo(result.hitPointWorld),
    };
  }
}
