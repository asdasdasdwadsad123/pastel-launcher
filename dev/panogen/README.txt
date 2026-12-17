360도 파노라마 제작 순서 (영상 -> 런처 배경)
 1) python track.py   <영상.mp4> shifts.npy            프레임별 회전량 계산
 2) python build2.py  <영상.mp4> shifts.npy raw.png    각도 기준으로 이어 붙이기 (속도가 들쭉날쭉해도 상관없음)
 3) python loop3.py   raw.png loop.png meta.json       한 바퀴 길이 찾기 + 이음매 없는 루프 만들기
 4) python grade2.py  loop.png out                     파스텔 색감 3종 (lavender_pink / baby_blue / peach_pink)
 5) python make_panorama_js.py out_lavender_pink.png 를 JPG로 저장 후 적용
pano_loop_original.png 는 색 보정 전 원본 루프입니다 (4번부터 다시 하면 색만 바꿀 수 있습니다).
필요: Python, numpy, scipy, opencv-python
