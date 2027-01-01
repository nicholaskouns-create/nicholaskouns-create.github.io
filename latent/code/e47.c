#include <stdio.h>
int w[8];
int main(void){
  for(int a=-2;a<3;a++)for(int b=-2;b<3;b++)for(int c=-2;c<3;c++){int m=a+b+c; if(m>=0)w[m]++;}
  int d=0;
  for(int J=0;J<7;J++){int x=J*(J+1)-18; if(x*x==144) d+=(2*J+1)*(w[J]-w[J+1]);}
  printf("%d\n",d);}
