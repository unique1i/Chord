(function (global) {
  'use strict';
  var C = global.CHORD = global.CHORD || {};

  C.page = {
    reel: {
      state: ['Input', 'Predicted'],
      caption: 'The same pretrained Chord model segments instances in rooms, a driving scene, a forest and a generated scene, as point clouds or Gaussian splats, and answers free-text queries. None of these scenes was used for training.'
    },
    sources: {
      gallery: [
        { img: 'scannetpp', name: 'ScanNet++', kind: 'Real indoor scan' },
        { img: 'arkitscenes', name: 'ARKitScenes', kind: 'Mobile indoor scan' },
        { img: 'hypersim', name: 'Hypersim', kind: 'Synthetic interior' },
        { img: 'interior_gs', name: 'InteriorGS', kind: 'Synthetic interior' },
        { img: 'hssd', name: 'HSSD', kind: 'Synthetic indoor scene' },
        { img: 'sage_10k', name: 'SAGE-10k', kind: 'Generated indoor layout' },
        { img: 'for_instance_v2', name: 'FOR-instanceV2', kind: 'Forest LiDAR' },
        { img: 'syn4d', name: 'Syn4D', kind: 'Dynamic objects' },
        { img: 'whu_urban3d', name: 'WHU-Urban3D', kind: 'Urban LiDAR' },
        { img: 'paris_lille_3d', name: 'Paris-Lille-3D', kind: 'Street LiDAR' },
        { img: 'urbansyn', name: 'UrbanSyn', kind: 'Synthetic street scene' },
        { img: 'realdrivesim', name: 'RealDriveSim', kind: 'Synthetic LiDAR' }
      ],
      caption: 'Twelve of the 17 training sources. A scene is drawn by its appearance, with its annotated instances in color, or split between the two.',
      table: {
        title: 'What each source contributes',
        sub: 'Of the 17 sources, 8 come as Gaussian splats and 14 as point clouds; 5 come as both.',
        corner: 'Source',
        spans: [{ name: '', n: 1 }, { name: 'Input', n: 2 }, { name: 'Supervision', n: 3 }, { name: 'Instance annotations', n: 2 }],
        cols: [
          { num: 0, name: 'Scenes' },
          { key: 'g', name: 'Splats', cls: 'gs' }, { key: 'p', name: 'Points', cls: 'pc' },
          { key: 'l', name: 'Language', cls: 'lang' }, { key: 'v', name: 'Visual', cls: 'vis' }, { key: 'i', name: 'Instances', cls: 'inst' },
          { num: 1, name: 'Splats' }, { num: 2, name: 'Points' }
        ],
        groups: [
          { name: 'Indoor', rows: [
            ['ScanNet', 'gplvi', [1301, 48217, 38349]],
            ['ScanNet++', 'gplvi', [906, 65578, 65578]],
            ['ARKitScenes', 'gplvi', [1290, 27434, 27436]],
            ['Hypersim', 'gplvi', [412, 57235, 57949]],
            ['HM3D', 'gplvi', [900, 114241, 114339]],
            ['InteriorGS', 'glvi', [900, 238755, null]],
            ['Matterport3D', 'glv', [1788, 0, null]],
            ['HSSD', 'pi', [168, null, 53846]],
            ['Replica', 'pi', [18, null, 2443]],
            ['SAGE-10k', 'pi', [10000, null, 861663]]] },
          { name: 'Outdoor', rows: [
            ['DL3DV', 'glv', [4761, 0, null]],
            ['FOR-instanceV2', 'pi', [65, null, 9390]],
            ['WHU-Urban3D', 'pi', [50, null, 7687]],
            ['Paris-Lille-3D', 'pi', [4, null, 1695]],
            ['UrbanSyn', 'pi', [7519, null, 90738]],
            ['RealDriveSim', 'pi', [12686, null, 823227]]] },
          { name: 'Objects', rows: [
            ['Syn4D', 'pi', [256, null, 5318]]] }
        ],
        total: ['Total', [43024, 551460, 2159658]],
        note: 'Language and visual features are supervised on Gaussian splats; a paired point cloud learns them from the splats of the same scene. ' +
          'Instance annotations are counted per scene and representation, without deduplication between splats and points. ' +
          'Matterport3D counts regions, DL3DV its filtered outdoor scenes, RealDriveSim its LiDAR scans and Syn4D its sequences.'
      }
    },
    compare: {
      gs: 'lounge_gs', pc: 'lounge_pc',
      view: { yaw: 0.9, pitch: 1.0, margin: 1.15, splat: 1.25 },
      notes: {
        auto: 'Instance masks, with colors matched across the divider.',
        lang: 'Language features, as principal-component colors shared by both sides.',
        vis: 'Visual features, as principal-component colors shared by both sides.',
        rgb: '<b>Lounge.</b> From the ScanNet++ validation split, given as {gs} Gaussians and as {pc} points.'
      }
    },
    tags: {
      predicted: { gs: ['Predicted from Gaussian splats', 'From splats'], pc: ['Predicted from the point cloud', 'From points'] },
      input: { gs: ['Input: Gaussian splats', 'Input: splats'], pc: ['Input: point cloud', 'Input: points'] }
    },
    pair: { gs: 'lounge_gs', pc: 'lounge_pc' },
    play: [
      { id: 'room_s3dis_lobby', chip: 'Lobby', text: '<b>Lobby.</b> A room of S3DIS Area 5, given as {n} points. S3DIS is not a training source.' },
      { id: 'snpp_bcd_pc', chip: 'Bedroom', text: '<b>Bedroom.</b> From the ScanNet++ validation split, given as {n} points.' },
      { id: 'snpp_a24_pc', chip: 'Study', text: '<b>Study.</b> From the ScanNet++ validation split, given as {n} points.' },
      { id: 'street_waymo', chip: 'Driving', text: '<b>Driving.</b> One LiDAR sweep from the Waymo validation split, {n} points drawn by height.' },
      { id: 'street_kitti360', chip: 'Urban street', text: '<b>Urban street.</b> A street crossing from the KITTI-360 validation split, {n} LiDAR points accumulated over a drive.' },
      { id: 'forest_culs', chip: 'Forest 1', text: '<b>Forest 1.</b> A pine stand from the FOR-instanceV2 test split, {n} LiDAR points without color, drawn by height. Each tree is one instance.' },
      { id: 'forest_nibio17', chip: 'Forest 2', text: '<b>Forest 2.</b> A second plot from the FOR-instanceV2 test split, {n} LiDAR points without color, drawn by height. Each tree is one instance.' },
      { id: 'snpp_3e8_gs', chip: 'Office', text: '<b>Office.</b> From the ScanNet++ validation split, given as {n} Gaussians.' },
      { id: 'snpp_bde_gs', chip: 'Classroom', text: '<b>Classroom.</b> From the ScanNet++ validation split, given as {n} Gaussians.' },
      { id: 'snpp_38d_gs', chip: 'Seminar room', text: '<b>Seminar room.</b> From the ScanNet++ validation split, given as {n} Gaussians.' },
      { id: 'igs_store', chip: 'Store', text: '<b>Store.</b> A hard case from the InteriorGS test split: a convenience store with about 3,300 annotated objects, given as {n} Gaussians. Larger products are separated; the smallest, a few Gaussians each, are often merged.' },
      { id: 'atlas_kitchen', chip: 'Generated kitchen', text: '<b>Generated kitchen.</b> A demo scene of the World Labs Atlas model, generated from five images and given as {n} Gaussians. Never seen in training.' }
    ],
    features: {
      id: 'igs_restaurant_a',
      views: {
        lang: { tag: ['Predicted language features', 'Language features'], note: '<b>Restaurant.</b> From the InteriorGS test split, given as {n} Gaussians. The input is left of the divider and its predicted language features are right of it.' },
        vis: { tag: ['Predicted visual features', 'Visual features'], note: '<b>Restaurant.</b> From the InteriorGS test split, given as {n} Gaussians. The input is left of the divider and its predicted visual features are right of it.' }
      }
    }
  };

  C.page.duel = {
    given: [{ key: 'input', name: 'Input' }, { key: 'truth', name: 'Ground truth' }],
    models: [{ key: 'PointSam', name: 'Point-SAM' }, { key: 'Easy3d', name: 'Easy3D' }, { key: 'Snap', name: 'SNAP-C' }], start: 'Snap',
    marked: true, wrong: [220, 38, 38],
    scenes: [
      { id: 'cmp_office', layers: 'cmp_office', chip: 'Office', source: 'ScanNet++ validation room', objects: 49, iou: { Chord: 76.7, Snap: 52.5, Easy3d: 55.6, PointSam: 25.3 }, view: {yaw: 4.8, pitch: 1.1, zoom: 0.94} },
      { id: 'cmp_seminar', layers: 'cmp_seminar', chip: 'Seminar room', source: 'ScanNet++ validation room', objects: 88, iou: { Chord: 72.0, Snap: 52.9, Easy3d: 50.3, PointSam: 11.4 }, view: {yaw: 4.8, pitch: 1.1, zoom: 1.25} },
      { id: 'snpp_bcd_pc', layers: 'cmp_snpp_bcd_pc', chip: 'Bedroom', source: 'ScanNet++ validation room', objects: 25, iou: { Chord: 72.6, Snap: 53.0, Easy3d: 55.8, PointSam: 18.7 }, view: {yaw: 5.6, pitch: 1.05, zoom: 1.1} },
      { id: 'street_waymo', layers: 'cmp_street_waymo', chip: 'Driving', source: 'Waymo validation sweep', objects: 86, iou: { Chord: 82.1, Snap: 68.7, Easy3d: 3.6, PointSam: 5.5 } }
    ],
    claim: '<b class="wrong">Red</b> marks segmentation errors, the points that at least one mask misses or wrongly includes.',
    note: '{source}, {k} objects. Object-average IoU: {name} {a}, Chord {b}.',
    noteGiven: '{source}, {k} objects. Object-average IoU: Chord {b}.'
  };

  C.page.queries = {
    found: [37, 99, 235],
    scenes: [
      { id: 'ov_cafe', layers: 'ov_cafe', chip: 'Bakery', source: 'InteriorGS test scene', view: {yaw: 0.9, pitch: 0.72, zoom: 1.1}, queries: [
        { key: 'q0', name: 'a way to the next room', bit: 0, iou: [4.2, 78.1] },
        { key: 'q1', name: 'an upholstered armchair', bit: 1, iou: [4.3, 73.2] },
        { key: 'q2', name: 'desserts', bit: 2, iou: [0.0, 45.7] }
      ] },
      { id: 'ov_coffee_shop', layers: 'ov_coffee_shop', chip: 'Café', source: 'InteriorGS test scene', view: {yaw: 0.9, pitch: 0.72, zoom: 1.1}, queries: [
        { key: 'q0', name: 'art hanging on the wall', bit: 0, iou: [0.1, 89.5] },
        { key: 'q1', name: 'cafe chairs', bit: 1, iou: [35.3, 81.3] },
        { key: 'q2', name: 'big glass windows', bit: 2, iou: [5.5, 49.6] }
      ] },
      { id: 'ov_kindergarten', layers: 'ov_kindergarten', chip: 'Kindergarten', source: 'InteriorGS test scene', view: {yaw: 0.9, pitch: 0.72, zoom: 1.1}, queries: [
        { key: 'q0', name: 'storage cabinet', bit: 0, iou: [13.0, 70.3] },
        { key: 'q1', name: 'toy', bit: 1, iou: [0.6, 52.1] },
        { key: 'q2', name: 'a table to work at', bit: 2, iou: [32.4, 77.8] }
      ] },
      { id: 'ov_bistro', layers: 'ov_bistro', chip: 'Bistro', source: 'InteriorGS test scene', view: {yaw: 0.9, pitch: 0.72, zoom: 1.2}, queries: [
        { key: 'q0', name: 'a passage to another room', bit: 0, iou: [0.2, 64.4] },
        { key: 'q1', name: 'chandelier', bit: 1, iou: [9.4, 70.7] },
        { key: 'q2', name: 'armchair', bit: 2, iou: [57.0, 84.8] }
      ] },
      { id: 'igs_restaurant_a', layers: 'ov_restaurant', chip: 'Restaurant', source: 'InteriorGS test scene', view: {yaw: 4.47, pitch: 0.84, zoom: 1.15}, queries: [
        { key: 'q0', name: 'how to leave the room', bit: 0, iou: [0.0, 55.1] },
        { key: 'q1', name: 'freezer', bit: 1, iou: [0.0, 43.8] },
        { key: 'q2', name: 'chair', bit: 2, iou: [58.6, 84.3] }
      ] },
      { id: 'igs_store', layers: 'ov_store', chip: 'Store', source: 'InteriorGS test scene', view: {yaw: 5.09, pitch: 0.9, zoom: 1.15}, queries: [
        { key: 'q0', name: 'food packages', bit: 0, iou: [0.0, 44.2] },
        { key: 'q1', name: 'wall art', bit: 1, iou: [18.7, 59.2] },
        { key: 'q2', name: 'monitor', bit: 2, iou: [0.0, 33.3] }
      ] }
    ],
    claim: '<b class="found">Blue</b> marks the Gaussians that a method returns for the text query.',
    note: '{source}. IoU with the labelled objects: Chorus {a}, Chord {b}.'
  };

  C.tables = [
    {
      box: '#tables-inst', head: '#head-inst',
      title: 'Comparison on promptable instance segmentation',
      lead: 'Each object of a scene is prompted with one click, the same click for every method.',
      sub: 'Object-average IoU (%) from one click on point clouds. Chord leads on seven of eight benchmarks.',
      corner: 'Benchmark',
      cols: ['Point-SAM', 'Easy3D', 'SNAP-C', 'Chord (ours)'], ours: [3],
      rows: [
        { group: 'Indoor' },
        { label: 'ScanNet', values: [50.88, 69.34, 69.80, 74.54] },
        { label: 'ScanNet++', values: [13.39, 44.69, 44.55, 56.41] },
        { label: 'S3DIS', sub: 'crops', values: [45.00, 60.44, 55.87, 62.97] },
        { label: 'S3DIS', sub: 'full rooms', values: [35.60, 59.82, 53.86, 61.87] },
        { group: 'Outdoor' },
        { label: 'KITTI-360', sub: 'crops', values: [59.81, 47.94, 65.55, 70.85] },
        { label: 'KITTI-360', sub: 'static, full', values: [2.19, 2.81, 35.81, 42.67] },
        { label: 'KITTI-360', sub: 'single scan', values: [11.17, 15.81, 79.69, 77.28] },
        { label: 'Waymo', sub: 'single scan', values: [12.84, 7.63, 69.15, 76.33] }
      ],
      note: 'Each object receives one click at the point nearest its centroid. All methods run their released checkpoints with the same clicks and scoring. None trains on S3DIS, KITTI-360 or Waymo.'
    },
    {
      box: '#tables-lang', head: '#head-lang',
      title: 'Comparison on open-vocabulary semantic segmentation',
      lead: 'A scene is queried with free text, and each method returns the Gaussians whose language features match the query.',
      sub: 'Foreground mIoU (%) on Gaussian splats. The full Chord model leads on all four benchmarks.',
      corner: 'Benchmark',
      cols: ['Mosaic3D', 'SceneSplat', 'Chorus', 'Chord (ours, 3 sources)', 'Chord (ours)'], ours: [3, 4],
      rows: [
        { label: 'ScanNet200', values: [15.70, 22.50, 24.60, 24.82, 25.33] },
        { label: 'Matterport3D', values: [13.10, 14.00, 18.70, 19.25, 21.57] },
        { label: 'ScanNet++', values: [18.00, 28.60, 29.60, 34.14, 35.60] },
        { label: 'InteriorGS', values: [9.40, 10.00, 15.70, 13.72, 24.90] }
      ],
      note: 'The three-source model trains on ScanNet, ScanNet++ and Matterport3D, the training data of SceneSplat and Chorus. The full model uses all 17 sources, which include InteriorGS.'
    },
    {
      box: '#tables-transfer',
      title: 'Comparison on downstream segmentation',
      sub: 'Validation AP<sub>50</sub> (%) after finetuning with a new head. Chord leads on all four benchmarks.',
      corner: 'Benchmark',
      cols: ['Utonia', 'Volt-B', 'Chorus', 'Chord (ours)'], ours: [3],
      rows: [
        { group: 'Instance segmentation with SPFormer' },
        { label: 'ScanNet', values: [69.59, 76.06, 75.69, 80.38] },
        { label: 'ScanNet200', values: [36.52, 47.02, 43.09, 49.20] },
        { label: 'ScanNet++', values: [52.73, 52.40, 54.15, 58.80] },
        { group: 'Functional-part segmentation' },
        { label: 'SceneFun3D', values: [53.06, 51.28, 55.55, 57.14] }
      ],
      note: 'All results are our runs. The baselines start from their released pretrained checkpoints. On SceneFun3D all encoders share one finetuning recipe, and Volt-B starts from a ScanNet200 semantic-segmentation checkpoint.'
    }
  ];

})(window);
