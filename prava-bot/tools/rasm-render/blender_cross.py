"""Original 3D intersection preview: blender -b -t 6 --python blender_cross.py -- R-010 /absolute/output.png

Supports basic four-way intersections, priority signs and horizontal tram tracks.
Other layouts are deliberately rejected until their geometry is implemented.
"""
import bpy, math, json, sys, random, subprocess, tempfile
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from batch_blender import supported
qid, output = sys.argv[sys.argv.index('--')+1:][:2]
q = next(q for q in json.loads((ROOT/'questions.json').read_text()) if str(q['id']) == qid)
s = q['pic']
if not supported(q):
    raise ValueError('Unsupported intersection geometry or road sign')
random.seed(22)
temp_dir=tempfile.TemporaryDirectory()
model_path=Path(temp_dir.name)/'malibu.glb'
subprocess.run(['node',str(Path(__file__).with_name('unpack-model.mjs')),str(ROOT/'webapp/models/malibu.glb'),str(model_path)],check=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene

def mat(name, color, roughness=.65, noise=None):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    nodes=m.node_tree.nodes; links=m.node_tree.links; bs=nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=roughness
    if noise:
        tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=noise;tex.inputs['Detail'].default_value=3
        coord=nodes.new('ShaderNodeTexCoord');links.new(coord.outputs['Object'],tex.inputs['Vector'])
        ramp=nodes.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.16;ramp.color_ramp.elements[0].color=(*(x*.68 for x in color),1);ramp.color_ramp.elements[1].position=.84;ramp.color_ramp.elements[1].color=(*(min(1,x*1.28) for x in color),1)
        links.new(tex.outputs['Fac'],ramp.inputs[0]);links.new(ramp.outputs[0],bs.inputs['Base Color'])
        bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.20;bump.inputs['Distance'].default_value=.045;links.new(tex.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    return m

grass=mat('grass',(.19,.29,.075),.95,24); asphalt=mat('asphalt',(.14,.155,.17),.95,55)
concrete=mat('concrete',(.48,.47,.43),.93,12); curb=mat('curb',(.7,.69,.66),.8); paint=mat('road paint',(.84,.84,.77),.78,45)
bark=mat('bark',(.16,.095,.045),.94,8)
greens=[mat('leaves'+str(i),c,.95,8) for i,c in enumerate([(.08,.18,.045),(.12,.24,.06),(.16,.29,.075),(.11,.21,.045)])]

def cube(name, loc, dim, material, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(material)
    if bevel: mod=o.modifiers.new('soft edges','BEVEL');mod.width=bevel;mod.segments=3;mod=o.modifiers.new('normals','WEIGHTED_NORMAL')
    return o

def poly(name, points, z, material):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata([(x,y,z) for x,y in points],[],[list(range(len(points)))]);mesh.update();ob=bpy.data.objects.new(name,mesh);scene.collection.objects.link(ob);ob.data.materials.append(material);return ob

cube('terrain',(0,0,-.26),(120,120,.5),grass)
road = s['t']=='road'
lanes=s.get('lanes',2);half=lanes*3.5/2
if road:
    cube('road',(0,0,.005),(2*half,90,.02),asphalt)
    for side in (-1,1):
        cube('sidewalk',(side*(half+1.5),0,.09),(3,90,.16),concrete,.025)
        segments=[(-45,-2.1),(2.1,45)] if s.get('zebra') else [(-45,45)]
        for a,b in segments:cube('curb',(side*(half+.06),(a+b)/2,.135),(.16,b-a,.23),curb,.028)
        cube('edge line',(side*(half-.18),0,.027),(.10,90,.012),paint)
    for i in range(1,lanes):
        x=-half+i*3.5
        if s.get('solid'):
            cube('solid center line',(x,0,.027),(.15,90,.012),paint)
        else:
            for y in range(-42,43,6):
                if s.get('zebra') and abs(y)<4:continue
                cube('lane dash',(x,y,.027),(.14,2.9,.012),paint)
    if s.get('zebra'):
        for i in range(int(2*half/.9)):
            x=-half+.45+i*.9
            cube('zebra stripe',(x,0,.03),(.48,4,.014),paint)
    if s.get('oneway'):
        for i in range(lanes):
            x=-half+(i+.5)*3.5
            for y in (-16,11):
                poly('lane direction',[(x-.10,y-1.2),(x+.10,y-1.2),(x+.10,y+.3),(x+.48,y+.3),(x,y+1.2),(x-.48,y+.3),(x-.10,y+.3)],.04,paint)
else:
    # Union of the two road surfaces without coplanar overlap.
    cube('east-west road',(0,0,.005),(90,8,.02),asphalt)
    for sg in (-1,1):cube('north-south road',(0,sg*24.5,.005),(8,41,.02),asphalt)
    for sx in (-1,1):
        for sy in (-1,1):
            cube('horizontal sidewalk',(sx*26,sy*5.5,.09),(44,3,.16),concrete,.025)
            cube('vertical sidewalk',(sx*5.5,sy*27.5,.09),(3,41,.16),concrete,.025)
            cube('horizontal curb',(sx*26,sy*4.06,.135),(44,.16,.23),curb,.028)
            cube('vertical curb',(sx*4.06,sy*26,.135),(.16,44,.23),curb,.028)
    for i in range(8,43,6):
        for sg in (-1,1):
            cube('dash',(sg*i,0,.027),(2.9,.13,.012),paint)
            cube('dash',(0,sg*i,.027),(.13,2.9,.012),paint)

if s.get('tram'):
    rail=mat('steel rails',(.31,.33,.35),.26); rail.node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value=.8
    track=mat('track bed',(.25,.26,.265),.9,32)
    for cy in (-1.65,1.65):
        cube('embedded track',(0,cy,.027),(90,1.8,.017),track)
        for dy in (-.72,.72):cube('rail',(0,cy+dy,.052),(90,.075,.035),rail,.01)

# Low foliage with natural irregular crowns, no visual obstruction of vehicles.
def tree(x,y,h):
    bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=.145,depth=h*.7,location=(x,y,h*.35));bpy.context.object.data.materials.append(bark)
    for k in range(16):
        a=random.random()*math.tau;r=random.random()**.5*h*.27;zz=h*.72+random.uniform(-.13,.18)*h
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=h*random.uniform(.13,.22),location=(x+math.cos(a)*r,y+math.sin(a)*r,zz));ob=bpy.context.object;ob.scale.z=1.2;ob.data.materials.append(random.choice(greens));
        for p in ob.data.polygons:p.use_smooth=True
trees=[(-10,-13),(-18,-12),(11,-13),(19,-15),(-12,12),(-18,17),(12,12),(18,18)]
if road:trees=[(side*(half+4.8),y) for side in (-1,1) for y in (-18,-9,8,17)]
for x,y in trees:tree(x,y,random.uniform(4,5.2))

colors={'red':(.66,.018,.022),'blue':(.018,.13,.62),'green':(.025,.42,.07),'yellow':(.9,.57,.015),'white':(.8,.8,.78),'black':(.018,.02,.025),'orange':(.9,.2,.025)}
out={'S':Vector((0,-1)),'N':Vector((0,1)),'E':Vector((1,0)),'W':Vector((-1,0))}
def right(h):return Vector((h.y,-h.x))
def left(h):return -right(h)

def group(name,pos,h):
    o=bpy.data.objects.new(name,None);scene.collection.objects.link(o);o.location=(pos.x,pos.y,0);o.rotation_euler.z=math.atan2(h.x,-h.y);return o

def localbox(root,name,loc,dim,material,bevel=0):
    ob=cube(name,loc,dim,material,bevel);ob.parent=root;return ob

def add_tram(pos,h):
    root=group('tram',pos,h);yellow=mat('tram body',(.82,.54,.065),.38);dark=mat('tram windows',(.035,.065,.085),.22);roof=mat('tram roof',(.55,.57,.58),.74);red=mat('tram trim',(.52,.025,.025),.48)
    localbox(root,'tram shell',(0,0,1.76),(2.55,12.8,2.84),yellow,.21)
    localbox(root,'tram roof',(0,0,3.23),(2.46,12.45,.22),roof,.12)
    localbox(root,'tram bottom',(0,0,.52),(2.4,12.1,.32),red,.12)
    for sx in (-1,1):
        for i in range(6):
            y=-5.25+i*2.1
            localbox(root,'side window',(sx*1.279,y,2.18),(.025,1.43,.95),dark,.012)
        for y in (-3.3,3.3):localbox(root,'door seam',(sx*1.282,y,1.18),(.035,.065,1.1),dark)
    for sy in (-1,1):
        localbox(root,'cab window',(0,sy*6.42,2.19),(1.84,.025,.91),dark,.012)
        for x in (-.86,.86):localbox(root,'lamp',(x,sy*6.42,.86),(.28,.033,.23),paint,.012)
    localbox(root,'pantograph base',(0,0,3.44),(1.2,1.8,.2),dark,.05)
    for a in (-1,1):
        ob=localbox(root,'pantograph arm',(0,a*.35,3.88),(.1,1.05,.1),roof,.015);ob.rotation_euler.x=a*.65
    localbox(root,'pantograph top',(0,0,4.22),(1.7,.13,.11),roof,.02)

# Geometrically exact priority signs. Faces are tilted toward the exam camera
# for readability; the pole still stands on the respective approach's right.
def sign_post(code,d):
    o=out[d];h=-o;pos=o*6.8+right(h)*5.2
    if road:pos=Vector((half+1,-2.4))
    gray=mat('sign pole',(.38,.40,.41),.53);white=mat('sign white',(.93,.93,.88),.48);yellow=mat('sign yellow',(.94,.69,.045),.5);red=mat('sign red',(.76,.025,.025),.5)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.065,depth=2.55,location=(*pos,1.275));bpy.context.object.data.materials.append(gray)
    center=Vector((*pos,2.65));normal=(Vector((9,-28,23))-center).normalized();horizontal=Vector((0,0,1)).cross(normal).normalized();vertical=normal.cross(horizontal).normalized()
    def face(name,coords,material,depth):
        verts=[center+horizontal*x+vertical*y+normal*depth for x,y in coords];mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],[list(range(len(verts)))]);mesh.update();ob=bpy.data.objects.new(name,mesh);scene.collection.objects.link(ob);mesh.materials.append(material)
    if code=='2.1':
        diamond=[(0,.82),(.82,0),(0,-.82),(-.82,0)];face('priority white diamond',diamond,white,0);face('priority yellow diamond',[(x*.74,y*.74) for x,y in diamond],yellow,.015)
    elif code=='2.4':
        triangle=[(-.88,.55),(.88,.55),(0,-.94)];face('yield red triangle',triangle,red,0);face('yield white center',[(x*.73,y*.73) for x,y in triangle],white,.015)
    elif code=='5.16':
        blue=mat('pedestrian sign blue',(.018,.16,.65),.52);black=mat('pedestrian symbol',(.015,.016,.018),.58)
        square=[(-.82,-.82),(.82,-.82),(.82,.82),(-.82,.82)]
        face('crossing white border',square,white,0);face('crossing blue panel',[(x*.94,y*.94) for x,y in square],blue,.015)
        face('crossing white triangle',[(0,.67),(-.67,-.61),(.67,-.61)],white,.03)
        def segment(a,b,width):
            dx,dy=b[0]-a[0],b[1]-a[1];length=math.hypot(dx,dy);ox,oy=-dy/length*width/2,dx/length*width/2
            face('pedestrian pictogram',[(a[0]+ox,a[1]+oy),(b[0]+ox,b[1]+oy),(b[0]-ox,b[1]-oy),(a[0]-ox,a[1]-oy)],black,.045)
        face('pedestrian head',[(.05+.085*math.cos(i*math.tau/16),.33+.085*math.sin(i*math.tau/16)) for i in range(16)],black,.045)
        for a,b,w in [((.035,.23),(-.03,-.07),.12),((-.015,.17),(-.23,.03),.07),((.015,.16),(.20,-.01),.07),((-.03,-.07),(-.28,-.39),.09),((-.03,-.07),(.25,-.41),.09)]:segment(a,b,w)
        for x in (-.34,0,.34):face('crossing pictogram stripes',[(x-.08,-.51),(x+.08,-.51),(x+.14,-.42),(x-.03,-.42)],black,.045)
    else:
        octagon=[(.76*math.cos(math.pi/8+i*math.pi/4),.76*math.sin(math.pi/8+i*math.pi/4)) for i in range(8)];face('stop white rim',octagon,white,0);face('stop red face',[(x*.90,y*.90) for x,y in octagon],red,.015)
        cu=bpy.data.curves.new('STOP text','FONT');cu.body='STOP';cu.align_x='CENTER';cu.align_y='CENTER';cu.size=.47;ob=bpy.data.objects.new('STOP',cu);scene.collection.objects.link(ob);ob.data.materials.append(white);ob.location=center+normal*.025;ob.rotation_euler=normal.to_track_quat('Z','Y').to_euler()
        # Stop line on the approach that actually has the STOP sign.
        p=o*7.35+right(h)*2
        line=cube('stop line',(*p,.04),(3.65,.32,.015),paint);line.rotation_euler.z=math.atan2(h.x,-h.y)

for direction,code in s.get('signs',{}).items():sign_post(code,'S' if road else direction)

def pedestrian(x,y,direction,color):
    root=group('pedestrian',Vector((x,y)),Vector((direction,0)));skin=mat('skin',(.48,.31,.20),.68);shirt=mat('clothes',color,.8);pants=mat('trousers',(.055,.072,.10),.8);hair=mat('hair',(.055,.032,.015),.92)
    def limb(a,b,r,material):
        a,b=Vector(a),Vector(b);v=b-a;bpy.ops.mesh.primitive_cylinder_add(vertices=14,radius=r,depth=v.length,location=(a+b)/2);ob=bpy.context.object;ob.rotation_euler=v.to_track_quat('Z','Y').to_euler();ob.data.materials.append(material);ob.parent=root
    localbox(root,'torso',(0,0,1.12),(.36,.23,.53),shirt,.08)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=.135,location=(0,0,1.60));ob=bpy.context.object;ob.scale.z=1.1;ob.data.materials.append(skin);ob.parent=root
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=.132,location=(0,.015,1.67));ob=bpy.context.object;ob.scale.z=.68;ob.data.materials.append(hair);ob.parent=root
    for side in (-1,1):
        limb((side*.11,0,.89),(side*.11,side*.17,.43),.08,pants);limb((side*.11,side*.17,.43),(side*.11,side*.26,.10),.065,pants)
        localbox(root,'shoe',(side*.11,side*.26-.04,.07),(.16,.28,.14),pants,.04)
        limb((side*.20,0,1.31),(side*.25,-side*.12,1.03),.057,shirt);limb((side*.25,-side*.12,1.03),(side*.25,-side*.22,.85),.044,skin)

if road and s.get('peds'):
    side=1 if s['peds']=='R' else -1
    for x,y,col in [(side*(half-.8),-.5,(.18,.26,.57)),(side*(half-1.9),.6,(.62,.13,.09))]:pedestrian(x,y,-side,col)

def add_car(c,pos,h):
    prev=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(model_path))
    objs=list(set(bpy.data.objects)-prev);meshes=[o for o in objs if o.type=='MESH'];
    for o in meshes:
        for slot in o.material_slots:
            if slot.material and 'malibupaint' in slot.material.name.lower():
                slot.material=slot.material.copy();bs=next((n for n in slot.material.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
                if bs is not None:
                    for link in list(bs.inputs['Base Color'].links):slot.material.node_tree.links.remove(link)
                    bs.inputs['Base Color'].default_value=(*colors[c['c']],1);bs.inputs['Metallic'].default_value=.38;bs.inputs['Roughness'].default_value=.28
    root=bpy.data.objects.new('exam car',None);scene.collection.objects.link(root)
    for o in objs:
        if o.parent not in objs:
            world=o.matrix_world.copy();o.parent=root;o.matrix_world=world
    bpy.context.view_layer.update();pts=[o.matrix_world@Vector(p) for o in meshes for p in o.bound_box]
    mn=Vector(tuple(min(p[i] for p in pts) for i in range(3)));mx=Vector(tuple(max(p[i] for p in pts) for i in range(3)));center=(mn+mx)/2;center.z=mn.z
    scale=4.7/max(mx.x-mn.x,mx.y-mn.y);rot=math.atan2(h.x,-h.y)
    root.scale=(scale,)*3;root.rotation_euler.z=rot;bpy.context.view_layer.update()
    root.location=Vector((pos.x,pos.y,.025))-root.matrix_world.to_3x3()@center

def arrow(points,col):
    # A white car's route must remain distinct from actual white road markings.
    m=mat('direction '+str(col),(.025,.31,.51) if col=='white' else colors[col],.72)
    z=.042+list(colors).index(col)*.003
    sides=[]
    for i,p in enumerate(points):
        h=(points[min(len(points)-1,i+1)]-points[max(0,i-1)]).normalized();r=right(h)*.15;sides.append((p+r,p-r))
    poly('route',[p[0] for p in sides]+[p[1] for p in reversed(sides)],z,m)
    e=points[-1];h=(e-points[-2]).normalized();r=right(h);p=e-h*.95
    poly('arrow head',[e,p+r*.55,p-r*.55],z+.001,m)

for c in s['cars']:
    o=out[c['from']];h=-o;r=right(h)
    if road:
        def road_position(car):
            x=-half+(car['lane']+.5)*3.5 if car.get('lane') is not None else (1.75 if car['from']=='S' else -1.75)
            y=(150-car.get('y',250 if car['from']=='S' else 50))*.105
            return Vector((x,y))
        p=road_position(c);add_car(c,p,h);go=c.get('go','straight')
        if go=='back':arrow([p-h*3,p-h*10],c['c'])
        elif go=='straight':
            distance=8.5
            if s.get('zebra') and p.y*h.y<0:distance=min(distance,abs(p.y)-2.2)
            for other in s['cars']:
                if other is c:continue
                qpos=road_position(other);forward=(qpos-p).dot(h)
                if abs(qpos.x-p.x)<.3 and forward>0:distance=min(distance,forward-3.0)
            if distance>3.8:arrow([p+h*3,p+h*distance],c['c'])
        continue
    if c.get('kind')=='tram':
        p=o*c.get('d',13.7)+r*1.65;add_tram(p,h);arrow([o*6.5+r*1.65,h*10.8+r*1.65],'yellow');continue
    p=o*c.get('d',10.8)+r*2
    add_car(c,p,h)
    go=c.get('go','straight');start=o*6.5+r*2
    if go not in ('none','stop'):
        h1=left(h) if go=='left' else right(h) if go=='right' else h
        # In a tram scene the opposite vehicle may hide a long horizontal
        # arrow. End it just after the crossing so its head remains readable.
        merges_with_left=any(
            other is not c and other.get('go')=='left' and left(-out[other['from']])==h1
            for other in s['cars']
        )
        reach=6.0 if s.get('tram') and h1.x else 5.8 if go!='left' and merges_with_left else 10.8
        end=h1*reach+right(h1)*2
        if h1==h: arrow([start,end],c['c'])
        else:
            control=r*2+right(h1)*2
            pts=[(1-t)**2*start+2*(1-t)*t*control+t*t*end for t in [i/20 for i in range(21)]]
            arrow(pts,c['c'])

target=Vector((0,-2,0)) if road else Vector((0,0,0))
bpy.ops.object.camera_add(location=(8,-30,30) if road else (9,-28,30));cam=bpy.context.object;cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=32 if road else 46 if s.get('tram') else 39;scene.camera=cam
bpy.ops.object.light_add(type='SUN',location=(-10,-10,20));sun=bpy.context.object;sun.rotation_euler=(math.radians(26),math.radians(-25),math.radians(-25));sun.data.energy=2.6;sun.data.angle=math.radians(5)
scene.world.use_nodes=True;bg=scene.world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.62,.74,.9,1);bg.inputs[1].default_value=.42
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=False
scene.render.resolution_x=1200;scene.render.resolution_y=840;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG';scene.render.filepath=str(Path(output).resolve())
bpy.ops.render.render(write_still=True)
